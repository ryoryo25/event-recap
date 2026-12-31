import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  extractEventernoteUserId,
  parseEventernoteEventsHtml,
  parseValidYear,
} from './src/utils/eventernoteParser.ts';
import { recoverMissingEventernoteEvents } from './src/utils/eventernoteRecovery.ts';
import { computeRecapAnalytics } from './src/utils/recapAnalytics.ts';
import type { EventernoteEvent, EventernoteUserProfile, RecapResponse } from './src/types/recap.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const EVENTERNOTE_ORIGIN = 'https://www.eventernote.com';
const CACHE_TTL_MS = 60 * 1000; // 1 minute
const MAX_PAGES = 5;

interface CacheEntry {
  data: RecapResponse;
  expiresAt: number;
}

const recapCache = new Map<string, CacheEntry>();

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
};

async function fetchEventernotePage(
  userId: string,
  year: number,
  page: number,
  options?: { month?: number; limit?: number }
): Promise<Response> {
  const safeUser = encodeURIComponent(userId);
  const query = new URLSearchParams({
    year: String(year),
  });
  if (options?.month !== undefined) {
    query.set('month', String(options.month));
  }
  query.set('limit', String(options?.limit ?? 1000));
  if (page > 1) {
    query.set('page', String(page));
  }
  const url = `${EVENTERNOTE_ORIGIN}/users/${safeUser}/events/?${query.toString()}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: BROWSER_HEADERS,
      redirect: 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchUserRecapFromEventernote(userId: string, year: number): Promise<RecapResponse> {
  const cacheKey = `${userId.toLowerCase()}::${year}`;
  const cached = recapCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let profile: EventernoteUserProfile | null = null;
  let pageEventTotal: number | null = null;
  let monthlyCountsForYear: Record<number, number> | undefined;
  const allEvents: EventernoteEvent[] = [];
  const seenEventIds = new Set<string>();

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await fetchEventernotePage(userId, year, page);

    if (response.status === 404) {
      const err = new Error('USER_NOT_FOUND');
      throw err;
    }
    if (!response.ok) {
      const err = new Error(`UPSTREAM_HTTP_${response.status}`);
      throw err;
    }

    const html = await response.text();
    // Detect Eventernote soft-404 or nonexistent user page
    if (
      html.includes('ページが見つかりません') ||
      html.includes('お探しのページは見つかりませんでした') ||
      (!html.includes('gb_users_side_profile') && !html.includes('gb_event_list'))
    ) {
      const err = new Error('USER_NOT_FOUND');
      throw err;
    }

    const parsed = parseEventernoteEventsHtml(html, userId);
    if (!profile) {
      profile = parsed.profile;
    }
    if (pageEventTotal === null && parsed.pageEventTotal !== null) {
      pageEventTotal = parsed.pageEventTotal;
    }
    if (!monthlyCountsForYear && parsed.monthlyEventCounts[year]) {
      monthlyCountsForYear = parsed.monthlyEventCounts[year];
    }

    for (const ev of parsed.events) {
      const dedupeKey = `${ev.id}-${ev.date}-${ev.title}`;
      if (!seenEventIds.has(dedupeKey)) {
        seenEventIds.add(dedupeKey);
        allEvents.push(ev);
      }
    }

    if (!parsed.hasNextPage || !parsed.nextPageNumber || parsed.events.length === 0) {
      break;
    }
  }

  if (!profile) {
    throw new Error('USER_NOT_FOUND');
  }

  // Recover any cold-cached events omitted by Eventernote's list page bug
  const recovery = await recoverMissingEventernoteEvents({
    year,
    initialEvents: allEvents,
    pageEventTotal,
    monthlyEventCounts: monthlyCountsForYear,
    fetchSlice: async ({ year: sliceYear, month, limit, page }) => {
      const res = await fetchEventernotePage(userId, sliceYear, page, { month, limit });
      if (!res.ok) return [];
      const html = await res.text();
      return parseEventernoteEventsHtml(html, userId).events;
    },
  });

  const finalYearEvents = recovery.events.filter((e) => e.year === year);
  const analytics = computeRecapAnalytics(finalYearEvents, year, profile);
  const result: RecapResponse = {
    profile,
    year,
    events: finalYearEvents,
    analytics,
    isDemo: false,
    fetchedAt: new Date().toISOString(),
  };

  // Only cache when the fetched count matches Eventernote's reported total (or no total was reported)
  if (pageEventTotal === null || finalYearEvents.length >= pageEventTotal) {
    if (recapCache.size > 100) {
      const oldestKey = recapCache.keys().next().value;
      if (oldestKey) recapCache.delete(oldestKey);
    }
    recapCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  return result;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/eventernote/recap', async (req, res) => {
    const rawUser = typeof req.query.userId === 'string' ? req.query.userId : '';
    const userId = extractEventernoteUserId(rawUser);

    if (!userId) {
      return res.status(400).json({
        error: 'INVALID_USER_ID',
        message: '有効なイベンターノートID（英数字・アンダースコア・ハイフン）またはプロフィールURLを入力してください。',
      });
    }

    const defaultYear = new Date().getFullYear();
    const year = req.query.year ? parseValidYear(req.query.year) : defaultYear;
    if (!year) {
      return res.status(400).json({
        error: 'INVALID_YEAR',
        message: '年は2000年から2035年の間で指定してください。',
      });
    }

    try {
      const recap = await fetchUserRecapFromEventernote(userId, year);
      return res.json(recap);
    } catch (error) {
      const code = error instanceof Error ? error.message : 'UNKNOWN';
      if (code === 'USER_NOT_FOUND') {
        return res.status(404).json({
          error: 'USER_NOT_FOUND',
          message: `ユーザー「${userId}」が見つかりませんでした。IDのスペルや公開設定をご確認ください。`,
        });
      }
      if (error instanceof Error && error.name === 'AbortError') {
        return res.status(504).json({
          error: 'UPSTREAM_TIMEOUT',
          message: 'イベンターノートからの応答がタイムアウトしました。時間をおいて再度お試しください。',
        });
      }
      console.error('Eventernote fetch failed:', code);
      return res.status(502).json({
        error: 'UPSTREAM_ERROR',
        message: 'イベンターノートからイベント情報を取得できませんでした。しばらくしてからお試しください。',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EventRecap server running on http://localhost:${PORT}`);
  });
}

startServer();
