import type { EventernoteEvent, RecapResponse } from '../types/recap';
import { computeRecapAnalytics } from './recapAnalytics';
import {
  deduplicateEvents,
  parseEventTimeInfo,
  toSafeEventernoteUrl,
  toSafeImageUrl,
  type ParsedEventernotePage,
} from './eventernoteShared';

/**
 * Parses an Eventernote user events HTML string using the browser's native DOMParser
 * (zero server/Node dependencies, ideal for GitHub Pages static hosting).
 */
export function parseEventernoteHtmlInBrowser(
  html: string,
  fallbackUserId = 'eventer'
): ParsedEventernotePage {
  if (typeof DOMParser === 'undefined') {
    throw new Error('DOMParser is only available in browser environments.');
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');

  const name1 =
    doc.querySelector('.gb_users_side_profile .desc .name1')?.textContent?.trim() ?? '';
  const name2 =
    doc.querySelector('.gb_users_side_profile .desc .name2')?.textContent?.trim() ?? '';
  const titleText = doc.querySelector('title')?.textContent?.trim() ?? '';

  // Also try extracting userId from title ("サンプルユーザー/sample_userの...") if sidebar absent
  let detectedUserId = name1;
  let displayName = name2 || name1;
  if (titleText) {
    const titleMatch = titleText.match(/^(.+?)\/([^\sの]+)の/);
    if (titleMatch) {
      if (!displayName) displayName = titleMatch[1].trim();
      if (!detectedUserId) detectedUserId = titleMatch[2].trim();
    }
  }

  const resolvedUserId = detectedUserId || fallbackUserId;
  const resolvedDisplayName = displayName || resolvedUserId;

  const avatarSrc = doc
    .querySelector('.gb_users_side_profile .thumb img')
    ?.getAttribute('src');
  const avatarUrl = toSafeImageUrl(avatarSrc);

  let totalAllTimeEvents = 0;
  const subtitleText = doc.querySelector('h2.gb_subtitle')?.textContent ?? '';
  const subtitleCountMatch = subtitleText.match(/\((\d+)件\)/);
  if (subtitleCountMatch) {
    totalAllTimeEvents = Number.parseInt(subtitleCountMatch[1], 10);
  }
  if (!totalAllTimeEvents) {
    doc.querySelectorAll('.gb_score_table a[href$="/events"]').forEach((el) => {
      const val = Number.parseInt(el.textContent?.trim() ?? '', 10);
      if (!Number.isNaN(val) && val > totalAllTimeEvents) {
        totalAllTimeEvents = val;
      }
    });
  }

  const favoriteArtists: string[] = [];
  doc.querySelectorAll('.gb_actors_list li a').forEach((el) => {
    const name = el.textContent?.trim();
    if (name && !favoriteArtists.includes(name)) {
      favoriteArtists.push(name);
    }
  });

  const yearsSet = new Set<number>();
  const monthlyEventCounts: Record<number, Record<number, number>> = {};
  doc
    .querySelectorAll('a[href*="/events/?year="], a[href*="/events?year="]')
    .forEach((el) => {
      const href = el.getAttribute('href') ?? '';
      const match = href.match(/[?&]year=(\d{4})(?:$|&)/);
      if (match) {
        const y = Number.parseInt(match[1], 10);
        if (y >= 2000 && y <= 2035) {
          yearsSet.add(y);
          const monthMatch = href.match(/[?&]month=(\d{1,2})(?:$|&)/);
          if (monthMatch && /\/users\/[^/]+\/events\/?\?/.test(href)) {
            const m = Number.parseInt(monthMatch[1], 10);
            const countVal = Number.parseInt(el.textContent?.trim() ?? '', 10);
            if (m >= 1 && m <= 12 && Number.isInteger(countVal) && countVal > 0) {
              if (!monthlyEventCounts[y]) {
                monthlyEventCounts[y] = {};
              }
              monthlyEventCounts[y][m] = countVal;
            }
          }
        }
      }
    });

  const events: EventernoteEvent[] = [];
  doc.querySelectorAll('.gb_event_list > ul > li').forEach((li) => {
    const titleLink = li.querySelector('.event h4 a');
    const title = titleLink?.textContent?.trim() ?? '';
    if (!title) return;

    const href = titleLink?.getAttribute('href') ?? '';
    const idMatch = href.match(/\/events\/(\d+)/);
    const id = idMatch ? idMatch[1] : `${title}-${events.length}`;
    const url = toSafeEventernoteUrl(href) ?? 'https://www.eventernote.com';

    const dateText = li.querySelector('.date p')?.textContent?.trim() ?? '';
    const dateMatch = dateText.match(/(\d{4})-(\d{2})-(\d{2})\s*\(([^)]+)\)/);
    if (!dateMatch) return;

    const year = Number.parseInt(dateMatch[1], 10);
    const month = Number.parseInt(dateMatch[2], 10);
    const day = Number.parseInt(dateMatch[3], 10);
    const weekday = dateMatch[4].trim();
    const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
    yearsSet.add(year);

    const imgSrc = li.querySelector('.date img')?.getAttribute('src');
    const imageUrl = toSafeImageUrl(imgSrc);

    const placeDivs = Array.from(li.querySelectorAll('.event .place'));
    const firstPlace = placeDivs[0];
    const venueLink = firstPlace?.querySelector('a');
    const venue =
      venueLink?.textContent?.trim() ||
      firstPlace?.textContent?.replace(/^会場:\s*/, '').trim() ||
      '会場未設定';
    const venueUrl = toSafeEventernoteUrl(venueLink?.getAttribute('href'));

    const timeText = placeDivs
      .slice(1)
      .map((div) => div.textContent ?? '')
      .join(' ');
    const timeInfo = parseEventTimeInfo(timeText);

    const artists: string[] = [];
    li.querySelectorAll('.event .actor ul li a').forEach((aEl) => {
      const artistName = aEl.textContent?.trim();
      if (artistName && !artists.includes(artistName)) {
        artists.push(artistName);
      }
    });

    const participantRaw = li.querySelector('.note_count p')?.textContent?.trim() ?? '';
    const participantCount = Number.parseInt(participantRaw.replace(/,/g, ''), 10) || 0;

    events.push({
      id,
      title,
      url,
      date,
      year,
      month,
      day,
      weekday,
      venue,
      venueUrl,
      openTime: timeInfo.openTime,
      startTime: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMinutes: timeInfo.durationMinutes,
      artists,
      participantCount,
      imageUrl,
    });
  });

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  let hasNextPage = false;
  let nextPageNumber: number | null = null;
  const nextHref = doc.querySelector('.pagination li.next a')?.getAttribute('href');
  if (nextHref) {
    const pageMatch = nextHref.match(/[?&]page=(\d+)/);
    if (pageMatch) {
      hasNextPage = true;
      nextPageNumber = Number.parseInt(pageMatch[1], 10);
    }
  }

  let pageEventTotal: number | null = null;
  const titleCountMatch = titleText.match(/\((\d+)\)/);
  if (titleCountMatch) {
    pageEventTotal = Number.parseInt(titleCountMatch[1], 10);
  }

  return {
    profile: {
      userId: resolvedUserId,
      displayName: resolvedDisplayName,
      avatarUrl,
      totalAllTimeEvents: totalAllTimeEvents || events.length,
      favoriteArtists,
      availableYears,
    },
    events,
    hasNextPage,
    nextPageNumber,
    pageEventTotal,
    monthlyEventCounts,
  };
}

/**
 * Builds a complete RecapResponse purely in the browser from pasted/uploaded Eventernote HTML.
 */
export function buildRecapFromHtmlInBrowser(
  html: string,
  preferredYear: number,
  fallbackUserId = 'eventer'
): RecapResponse {
  const parsed = parseEventernoteHtmlInBrowser(html, fallbackUserId);
  const uniqueEvents = deduplicateEvents(parsed.events);

  if (
    uniqueEvents.length === 0 &&
    !html.includes('gb_event_list') &&
    !html.includes('gb_users_side_profile')
  ) {
    throw new Error(
      'イベンターノートの参加イベント一覧ページのHTMLとして認識できませんでした。ページのHTMLソース全体または保存した.htmlファイルを指定してください。'
    );
  }

  // Pick preferredYear if events exist for it; otherwise auto-pick the most populated year in the HTML
  const preferredYearEvents = uniqueEvents.filter((e) => e.year === preferredYear);
  let targetYear = preferredYear;
  if (preferredYearEvents.length === 0 && uniqueEvents.length > 0) {
    const yearCounts = new Map<number, number>();
    for (const ev of uniqueEvents) {
      yearCounts.set(ev.year, (yearCounts.get(ev.year) ?? 0) + 1);
    }
    const topYear = Array.from(yearCounts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    if (topYear) {
      targetYear = topYear[0];
    }
  }

  const yearEvents = uniqueEvents.filter((e) => e.year === targetYear);
  const analytics = computeRecapAnalytics(yearEvents, targetYear, parsed.profile);

  return {
    profile: parsed.profile,
    year: targetYear,
    events: yearEvents,
    analytics,
    isDemo: false,
    fetchedAt: new Date().toISOString(),
  };
}
