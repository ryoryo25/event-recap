import * as cheerio from 'cheerio';
import type { EventernoteEvent, EventernoteUserProfile } from '../types/recap';

export interface ParsedEventernotePage {
  profile: EventernoteUserProfile;
  events: EventernoteEvent[];
  hasNextPage: boolean;
  nextPageNumber: number | null;
  pageEventTotal: number | null;
}

const VALID_USER_ID_PATTERN = /^[a-zA-Z0-9_.-]{1,64}$/;

/**
 * Extracts and validates an Eventernote user ID from a raw username,
 * @username, or full Eventernote profile/events URL.
 */
export function extractEventernoteUserId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  // Handle pasted URLs like https://www.eventernote.com/users/ry_2_hinata/events
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('eventernote.com/users/')) {
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(normalized);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'www.eventernote.com' && host !== 'eventernote.com') {
        return null;
      }
      const match = parsed.pathname.match(/^\/users\/([^/]+)/);
      if (!match) return null;
      candidate = decodeURIComponent(match[1]);
    } catch {
      return null;
    }
  } else if (candidate.startsWith('@')) {
    candidate = candidate.slice(1);
  }

  candidate = candidate.trim();
  if (!candidate || candidate.includes('..') || candidate.startsWith('.') || candidate.endsWith('.')) {
    return null;
  }

  if (!VALID_USER_ID_PATTERN.test(candidate)) {
    return null;
  }

  return candidate;
}

/**
 * Validates that a year value is within a reasonable range.
 */
export function parseValidYear(rawYear: unknown): number | null {
  const num = typeof rawYear === 'number' ? rawYear : Number.parseInt(String(rawYear ?? ''), 10);
  if (!Number.isInteger(num) || num < 2000 || num > 2035) {
    return null;
  }
  return num;
}

/**
 * Parses Eventernote time lines like "開場 15:00 開演 17:00 終演 20:00".
 */
export function parseEventTimeInfo(timeText: string): {
  openTime?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number | null;
} {
  const openMatch = timeText.match(/開場\s*(\d{1,2}:\d{2})/);
  const startMatch = timeText.match(/開演\s*(\d{1,2}:\d{2})/);
  const endMatch = timeText.match(/終演\s*(\d{1,2}:\d{2})/);

  const openTime = openMatch?.[1];
  const startTime = startMatch?.[1];
  const endTime = endMatch?.[1];

  const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
    return h * 60 + m;
  };

  let durationMinutes: number | null = null;
  const effectiveStart = startTime ?? openTime;
  if (effectiveStart && endTime) {
    const startMin = toMinutes(effectiveStart);
    let endMin = toMinutes(endTime);
    if (endMin < startMin) {
      endMin += 24 * 60;
    }
    const diff = endMin - startMin;
    if (diff > 0 && diff <= 16 * 60) {
      durationMinutes = diff;
    }
  }

  return { openTime, startTime, endTime, durationMinutes };
}

/**
 * Normalizes an Eventernote relative URL into a safe absolute HTTPS URL.
 */
export function toSafeEventernoteUrl(href?: string): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (trimmed.startsWith('/')) {
    return `https://www.eventernote.com${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.eventernote.com' || parsed.hostname === 'eventernote.com')
    ) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Validates that an image URL is an HTTPS Eventernote S3 asset.
 */
export function toSafeImageUrl(src?: string): string | undefined {
  if (!src) return undefined;
  try {
    const parsed = new URL(src.trim());
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.amazonaws.com') ||
        parsed.hostname === 'www.eventernote.com' ||
        parsed.hostname === 'eventernote.com')
    ) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Parses an Eventernote user events HTML page into structured profile + events data.
 */
export function parseEventernoteEventsHtml(html: string, requestedUserId: string): ParsedEventernotePage {
  const $ = cheerio.load(html);

  const name1 = $('.gb_users_side_profile .desc .name1').first().text().trim();
  const name2 = $('.gb_users_side_profile .desc .name2').first().text().trim();
  const titleText = $('title').first().text().trim();

  let displayName = name2 || name1 || requestedUserId;
  if (!name2 && titleText) {
    const titleNameMatch = titleText.match(/^(.+?)\/[^\s]+の/);
    if (titleNameMatch?.[1]) {
      displayName = titleNameMatch[1].trim();
    }
  }

  const avatarSrc = $('.gb_users_side_profile .thumb img').first().attr('src');
  const avatarUrl = toSafeImageUrl(avatarSrc);

  // Total all-time events from subtitle or score table
  let totalAllTimeEvents = 0;
  const subtitleText = $('h2.gb_subtitle').first().text();
  const subtitleCountMatch = subtitleText.match(/\((\d+)件\)/);
  if (subtitleCountMatch) {
    totalAllTimeEvents = Number.parseInt(subtitleCountMatch[1], 10);
  }
  if (!totalAllTimeEvents) {
    $('.gb_score_table a[href$="/events"]').each((_, el) => {
      const val = Number.parseInt($(el).text().trim(), 10);
      if (!Number.isNaN(val) && val > totalAllTimeEvents) {
        totalAllTimeEvents = val;
      }
    });
  }

  // Favorite artists from sidebar
  const favoriteArtists: string[] = [];
  $('.gb_actors_list li a').each((_, el) => {
    const name = $(el).text().trim();
    if (name && !favoriteArtists.includes(name)) {
      favoriteArtists.push(name);
    }
  });

  // Available years from calendar sidebar links
  const yearsSet = new Set<number>();
  $('a[href*="/events/?year="], a[href*="/events?year="]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const match = href.match(/[?&]year=(\d{4})(?:$|&)/);
    if (match) {
      const y = Number.parseInt(match[1], 10);
      if (y >= 2000 && y <= 2035) {
        yearsSet.add(y);
      }
    }
  });

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  // Parse events list
  const events: EventernoteEvent[] = [];
  $('.gb_event_list > ul > li').each((_, el) => {
    const $li = $(el);
    const titleLink = $li.find('.event h4 a').first();
    const title = titleLink.text().trim();
    if (!title) return;

    const href = titleLink.attr('href') ?? '';
    const idMatch = href.match(/\/events\/(\d+)/);
    const id = idMatch ? idMatch[1] : `${title}-${events.length}`;
    const url = toSafeEventernoteUrl(href) ?? 'https://www.eventernote.com';

    const dateText = $li.find('.date p').first().text().trim();
    const dateMatch = dateText.match(/(\d{4})-(\d{2})-(\d{2})\s*\(([^)]+)\)/);
    if (!dateMatch) return;

    const year = Number.parseInt(dateMatch[1], 10);
    const month = Number.parseInt(dateMatch[2], 10);
    const day = Number.parseInt(dateMatch[3], 10);
    const weekday = dateMatch[4].trim();
    const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;

    const imgSrc = $li.find('.date img').first().attr('src');
    const imageUrl = toSafeImageUrl(imgSrc);

    const placeDivs = $li.find('.event .place');
    const venueLink = placeDivs.first().find('a').first();
    const venue = venueLink.text().trim() || placeDivs.first().text().replace(/^会場:\s*/, '').trim() || '会場未設定';
    const venueUrl = toSafeEventernoteUrl(venueLink.attr('href'));

    let timeText = '';
    placeDivs.each((idx, div) => {
      if (idx > 0) {
        timeText += ' ' + $(div).text();
      }
    });
    const timeInfo = parseEventTimeInfo(timeText);

    const artists: string[] = [];
    $li.find('.event .actor ul li a').each((_, aEl) => {
      const artistName = $(aEl).text().trim();
      if (artistName && !artists.includes(artistName)) {
        artists.push(artistName);
      }
    });

    const participantRaw = $li.find('.note_count p').first().text().trim();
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

  // Detect pagination next page
  let hasNextPage = false;
  let nextPageNumber: number | null = null;
  const nextHref = $('.pagination li.next a').first().attr('href');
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
      userId: name1 || requestedUserId,
      displayName,
      avatarUrl,
      totalAllTimeEvents: totalAllTimeEvents || events.length,
      favoriteArtists,
      availableYears,
    },
    events,
    hasNextPage,
    nextPageNumber,
    pageEventTotal,
  };
}
