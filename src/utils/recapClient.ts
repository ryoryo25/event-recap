import type { EventernoteEvent, EventernoteUserProfile, RecapResponse } from '../types/recap';
import { deduplicateEvents } from './eventernoteShared';
import { parseEventernoteHtmlInBrowser } from './eventernoteBrowserParser';
import { recoverMissingEventernoteEvents, type EventernoteSliceQuery } from './eventernoteRecovery';
import { computeRecapAnalytics } from './recapAnalytics';

const MAX_WORKER_PAGES = 5;
const WORKER_STORAGE_KEY = 'eventrecap_worker_url_v1';

export class StaticHostingFetchError extends Error {
  readonly code = 'STATIC_HOST_NEEDS_HTML';
  constructor(message: string) {
    super(message);
    this.name = 'StaticHostingFetchError';
  }
}

export function normalizeWorkerOrApiUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    return '';
  }
  return '';
}

export function getSavedWorkerUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return normalizeWorkerOrApiUrl(localStorage.getItem(WORKER_STORAGE_KEY));
  } catch {
    return '';
  }
}

export function saveWorkerUrl(rawUrl: string): string {
  const normalized = normalizeWorkerOrApiUrl(rawUrl);
  try {
    if (typeof localStorage !== 'undefined') {
      if (normalized) {
        localStorage.setItem(WORKER_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(WORKER_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function getConfiguredWorkerUrl(): string {
  const envWorker = normalizeWorkerOrApiUrl(
    import.meta.env.VITE_CORS_PROXY_URL as string | undefined
  );
  return envWorker || getSavedWorkerUrl();
}

function buildEventernoteSliceUrl(userId: string, query: EventernoteSliceQuery): string {
  const params = new URLSearchParams({
    year: String(query.year),
  });
  if (query.month !== undefined) {
    params.set('month', String(query.month));
  }
  params.set('limit', String(query.limit));
  if (query.page > 1) {
    params.set('page', String(query.page));
  }
  return `https://www.eventernote.com/users/${encodeURIComponent(userId)}/events/?${params.toString()}`;
}

async function fetchWorkerText(endpoint: string): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'text/html,application/json;q=0.9,*/*;q=0.8' },
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchRecapViaCloudflareWorker(
  workerBaseUrl: string,
  userId: string,
  year: number
): Promise<RecapResponse> {
  let profile: EventernoteUserProfile | null = null;
  let pageEventTotal: number | null = null;
  let monthlyCountsForYear: Record<number, number> | undefined;
  const collected: EventernoteEvent[] = [];

  for (let page = 1; page <= MAX_WORKER_PAGES; page += 1) {
    const query = new URLSearchParams({
      userId,
      year: String(year),
      page: String(page),
    });
    const endpoint = `${workerBaseUrl}?${query.toString()}`;

    let res: Response;
    try {
      res = await fetchWorkerText(endpoint);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          'Cloudflare Worker からの応答がタイムアウトしました。時間をおいて再度お試しください。'
        );
      }
      throw new Error(
        'Cloudflare Worker へ接続できませんでした。Worker URL やデプロイ状態をご確認ください。'
      );
    }

    if (res.status === 404) {
      throw new Error(
        `ユーザー「${userId}」が見つかりませんでした。IDのスペルや公開設定をご確認ください。`
      );
    }
    if (!res.ok) {
      throw new Error(
        `Cloudflare Worker からイベント情報を取得できませんでした（HTTP ${res.status}）。`
      );
    }

    const html = await res.text();
    if (
      html.includes('ページが見つかりません') ||
      html.includes('お探しのページは見つかりませんでした') ||
      (!html.includes('gb_users_side_profile') && !html.includes('gb_event_list'))
    ) {
      throw new Error(
        `ユーザー「${userId}」が見つかりませんでした。IDのスペルや公開設定をご確認ください。`
      );
    }

    const parsed = parseEventernoteHtmlInBrowser(html, userId);
    if (!profile) {
      profile = parsed.profile;
    }
    if (pageEventTotal === null && parsed.pageEventTotal !== null) {
      pageEventTotal = parsed.pageEventTotal;
    }
    if (!monthlyCountsForYear && parsed.monthlyEventCounts[year]) {
      monthlyCountsForYear = parsed.monthlyEventCounts[year];
    }
    collected.push(...parsed.events);

    if (!parsed.hasNextPage || !parsed.nextPageNumber || parsed.events.length === 0) {
      break;
    }
  }

  if (!profile) {
    throw new Error(`ユーザー「${userId}」が見つかりませんでした。`);
  }

  const initialUnique = deduplicateEvents(collected).filter((e) => e.year === year);

  // Recover any cold-cached events omitted by Eventernote's list page bug.
  // Automatically falls back to Worker Mode 2 (?url=...) if an older Worker rejects month/limit/page>10.
  let preferUrlMode = false;
  const recovery = await recoverMissingEventernoteEvents({
    year,
    initialEvents: initialUnique,
    pageEventTotal,
    monthlyEventCounts: monthlyCountsForYear,
    fetchSlice: async (sliceQuery) => {
      const fetchViaUrlMode = async (): Promise<EventernoteEvent[]> => {
        const targetUrl = buildEventernoteSliceUrl(userId, sliceQuery);
        const urlEndpoint = `${workerBaseUrl}?${new URLSearchParams({ url: targetUrl }).toString()}`;
        const urlRes = await fetchWorkerText(urlEndpoint);
        if (!urlRes.ok) return [];
        const sliceHtml = await urlRes.text();
        return parseEventernoteHtmlInBrowser(sliceHtml, userId).events;
      };

      if (preferUrlMode) {
        return fetchViaUrlMode();
      }

      const params = new URLSearchParams({
        userId,
        year: String(sliceQuery.year),
        limit: String(sliceQuery.limit),
        page: String(sliceQuery.page),
      });
      if (sliceQuery.month !== undefined) {
        params.set('month', String(sliceQuery.month));
      }

      const mode1Endpoint = `${workerBaseUrl}?${params.toString()}`;
      const mode1Res = await fetchWorkerText(mode1Endpoint);
      if (mode1Res.ok) {
        const sliceHtml = await mode1Res.text();
        const events = parseEventernoteHtmlInBrowser(sliceHtml, userId).events;
        if (events.length <= sliceQuery.limit) {
          return events;
        }
      }

      // Older deployed Worker ignored limit/month or rejected page>10; switch to Mode 2 (?url=...)
      preferUrlMode = true;
      return fetchViaUrlMode();
    },
  });

  const uniqueEvents = recovery.events.filter((e) => e.year === year);
  const analytics = computeRecapAnalytics(uniqueEvents, year, profile);

  return {
    profile,
    year,
    events: uniqueEvents,
    analytics,
    isDemo: false,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches Recap data cleanly across both full-stack and GitHub Pages environments:
 * 1. In production static builds where VITE_CORS_PROXY_URL (Cloudflare Worker) is configured
 *    and no VITE_API_BASE_URL is set, calls the Cloudflare Worker directly (zero 404 noise).
 * 2. Otherwise calls the backend API (/api/eventernote/recap or VITE_API_BASE_URL).
 * 3. If /api returns 404/HTML (static host without build-time Worker env), checks for a
 *    saved Cloudflare Worker URL or guides the user to HTML import / Worker setup.
 */
export async function fetchRecapWithStaticFallback(
  userId: string,
  year: number
): Promise<RecapResponse> {
  const apiBase = normalizeWorkerOrApiUrl(import.meta.env.VITE_API_BASE_URL as string | undefined);
  const workerUrl = getConfiguredWorkerUrl();

  // Direct Cloudflare Worker path on GitHub Pages when Worker URL is configured
  if (import.meta.env.PROD && !apiBase && workerUrl) {
    return fetchRecapViaCloudflareWorker(workerUrl, userId, year);
  }

  const params = new URLSearchParams({ userId, year: String(year) });
  const endpoint = `${apiBase}/api/eventernote/recap?${params.toString()}`;

  let backendMissing = false;

  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') ?? '';

    if (contentType.includes('application/json')) {
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(
          payload?.message || 'イベント情報の取得に失敗しました。ユーザーIDをご確認ください。'
        );
      }
      return payload as RecapResponse;
    }

    if (res.status === 404 || contentType.includes('text/html')) {
      backendMissing = true;
    } else if (!res.ok) {
      throw new Error('イベンターノートからイベント情報を取得できませんでした。');
    }
  } catch (err) {
    if (err instanceof Error && !backendMissing && err.name !== 'TypeError') {
      throw err;
    }
    backendMissing = true;
  }

  // Fallback to Cloudflare Worker if configured
  if (workerUrl) {
    return fetchRecapViaCloudflareWorker(workerUrl, userId, year);
  }

  throw new StaticHostingFetchError(
    'GitHub Pages などの静的環境では Cloudflare Worker URL（VITE_CORS_PROXY_URL）を設定してください。'
  );
}
