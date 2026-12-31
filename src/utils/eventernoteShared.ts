import type { EventernoteEvent, EventernoteUserProfile } from '../types/recap';

export interface ParsedEventernotePage {
  profile: EventernoteUserProfile;
  events: EventernoteEvent[];
  hasNextPage: boolean;
  nextPageNumber: number | null;
  pageEventTotal: number | null;
  monthlyEventCounts: Record<number, Record<number, number>>;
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
 * Builds the canonical public Eventernote user events URL for a given userId and year.
 */
export function buildEventernoteEventsUrl(userId: string, year: number): string {
  const safeUser = encodeURIComponent(userId);
  return `https://www.eventernote.com/users/${safeUser}/events/?year=${year}&limit=1000`;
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
export function toSafeEventernoteUrl(href?: string | null): string | undefined {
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
export function toSafeImageUrl(src?: string | null): string | undefined {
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
 * Deduplicates parsed events that share the same id, date, and title.
 */
export function deduplicateEvents(events: EventernoteEvent[]): EventernoteEvent[] {
  const seen = new Set<string>();
  const unique: EventernoteEvent[] = [];
  for (const ev of events) {
    const key = `${ev.id}-${ev.date}-${ev.title}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(ev);
    }
  }
  return unique;
}
