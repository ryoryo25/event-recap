import type { EventernoteEvent, RankedItem } from '../types/recap';
import {
  extractConsolidatedEventArtists,
  findArtistMatchInTitle,
  getArtistNameVariants,
  inferGroupStructure,
  type InferredGroupStructure,
} from './artistAggregation';

export interface AttendanceFormatOptions {
  /** Wrap group name in square brackets: MM/dd [グループ名] イベント名 */
  bracketGroup?: boolean;
  /** Strip redundant leading group name from the event title when it already starts with the group name */
  deduplicateTitlePrefix?: boolean;
}

export interface GroupResolutionContext {
  favoriteArtists?: string[];
  topArtists?: RankedItem[];
  artistCounts?: Map<string, number>;
  groupStructure?: InferredGroupStructure;
}

export interface FormattedAttendanceEntry {
  event: EventernoteEvent;
  mmdd: string;
  groupName: string;
  displayTitle: string;
  line: string;
}

/**
 * Formats month and day as zero-padded MM/dd (e.g. 01/11, 12/25).
 */
export function formatMonthDay(month: number, day: number): string {
  const mm = String(Math.max(1, Math.min(12, Math.trunc(month)))).padStart(2, '0');
  const dd = String(Math.max(1, Math.min(31, Math.trunc(day)))).padStart(2, '0');
  return `${mm}/${dd}`;
}

/**
 * Builds a frequency map of artist appearances across a list of events.
 */
export function buildArtistCountMap(
  events: EventernoteEvent[],
  topArtists?: RankedItem[]
): Map<string, number> {
  const counts = new Map<string, number>();
  if (topArtists) {
    for (const item of topArtists) {
      counts.set(item.name, item.count);
    }
  }
  if (counts.size === 0) {
    for (const ev of events) {
      for (const artist of ev.artists) {
        counts.set(artist, (counts.get(artist) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/**
 * Resolves the most likely primary group / artist name for an event.
 * Priority:
 * 1. Consolidated event artists (collapses individual members into their group on group-wide events)
 * 2. Artist matching event.title (including base name without parenthetical alias, e.g. "日向坂46(けやき坂46)" matching "日向坂46")
 * 3. Artist in favoriteArtists (highest annual count, then favorite order)
 * 4. Artist with the highest annual count (then Eventernote listing order)
 * 5. If event.artists is empty, any favoriteArtist mentioned in event.title
 */
export function resolveEventGroupName(
  event: EventernoteEvent,
  context: GroupResolutionContext = {}
): string {
  const { favoriteArtists = [], artistCounts, groupStructure } = context;

  if (event.artists.length === 0) {
    const titleFavoriteMatches = favoriteArtists
      .map((name) => {
        const match = findArtistMatchInTitle(event.title, name);
        return { name, pos: match.pos, matchedLength: match.matchedLength };
      })
      .filter((m) => m.pos !== -1)
      .sort((a, b) => a.pos - b.pos || b.matchedLength - a.matchedLength);
    return titleFavoriteMatches[0]?.name ?? '';
  }

  if (event.artists.length === 1) {
    return event.artists[0];
  }

  const favoriteSet = new Set(favoriteArtists.map((a) => a.trim()).filter(Boolean));
  const candidateArtists = groupStructure
    ? extractConsolidatedEventArtists(event, groupStructure, favoriteSet)
    : event.artists;

  if (candidateArtists.length === 1) {
    return candidateArtists[0];
  }

  const pool = candidateArtists.length > 0 ? candidateArtists : event.artists;

  // 1. Artists explicitly appearing inside the event title (matches base name without parenthetical aliases too)
  const titleMatches = pool
    .map((name, order) => {
      const match = findArtistMatchInTitle(event.title, name);
      return {
        name,
        order,
        pos: match.pos,
        matchedLength: match.matchedLength,
      };
    })
    .filter((m) => m.pos !== -1)
    .sort((a, b) => a.pos - b.pos || b.matchedLength - a.matchedLength || a.order - b.order);

  if (titleMatches.length > 0) {
    return titleMatches[0].name;
  }

  // 2. Favorite artists present in consolidated candidates
  if (favoriteArtists.length > 0) {
    const favoriteIndex = new Map<string, number>();
    favoriteArtists.forEach((name, idx) => favoriteIndex.set(name, idx));

    const favMatches = pool
      .filter((name) => favoriteIndex.has(name))
      .sort((a, b) => {
        const countDiff = (artistCounts?.get(b) ?? 0) - (artistCounts?.get(a) ?? 0);
        if (countDiff !== 0) return countDiff;
        return (favoriteIndex.get(a) ?? 0) - (favoriteIndex.get(b) ?? 0);
      });

    if (favMatches.length > 0) {
      return favMatches[0];
    }
  }

  // 3. Most frequent artist in the year (groups typically appear across more events than individual members)
  if (artistCounts && artistCounts.size > 0) {
    const ranked = pool
      .map((name, order) => ({
        name,
        order,
        count: artistCounts.get(name) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.order - b.order);

    if (ranked[0].count > 0) {
      return ranked[0].name;
    }
  }

  return pool[0];
}

/**
 * Strips a redundant leading group name from an event title (e.g. "日向坂46 新春ライブ" -> "新春ライブ")
 * including parenthetical group aliases (e.g. group "日向坂46(けやき坂46)" stripping "日向坂46 "),
 * only when followed by whitespace or a clear delimiter, and never leaves the title empty.
 */
export function stripLeadingGroupFromTitle(title: string, groupName: string): string {
  const trimmedTitle = title.trim();
  const trimmedGroup = groupName.trim();
  if (!trimmedTitle || !trimmedGroup) return trimmedTitle;

  const variants = getArtistNameVariants(trimmedGroup);
  const prefixes = [variants.raw];
  if (variants.base !== variants.raw && variants.base.length >= 2) {
    prefixes.push(variants.base);
  }

  const lowerTitle = trimmedTitle.toLowerCase();
  for (const prefix of prefixes) {
    if (!lowerTitle.startsWith(prefix.toLowerCase())) continue;

    const remainder = trimmedTitle.slice(prefix.length);
    // Require a separator right after the group name (space, fullwidth space, colon, dash, slash, dot, quotes, etc.)
    if (!/^[\s\u3000・/／\-–—:：|｜『「]/.test(remainder)) {
      continue;
    }

    const cleaned = remainder.replace(/^[\s\u3000・/／\-–—:：|｜]+/, '').trim();
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  return trimmedTitle;
}

/**
 * Formats a single Eventernote event into a structured attendance entry.
 */
export function formatAttendanceEntry(
  event: EventernoteEvent,
  context: GroupResolutionContext = {},
  options: AttendanceFormatOptions = {}
): FormattedAttendanceEntry {
  const { bracketGroup = false, deduplicateTitlePrefix = true } = options;
  const mmdd = formatMonthDay(event.month, event.day);
  const groupName = resolveEventGroupName(event, context);
  const displayTitle =
    deduplicateTitlePrefix && groupName
      ? stripLeadingGroupFromTitle(event.title, groupName)
      : event.title.trim();

  const formattedGroup = groupName
    ? bracketGroup
      ? `[${groupName}]`
      : groupName
    : '';

  const line = formattedGroup
    ? `${mmdd} ${formattedGroup} ${displayTitle}`
    : `${mmdd} ${displayTitle}`;

  return {
    event,
    mmdd,
    groupName,
    displayTitle,
    line,
  };
}

/**
 * Formats a list of events into structured attendance entries and a joined plain-text block.
 */
export function buildAttendanceList(
  events: EventernoteEvent[],
  context: GroupResolutionContext = {},
  options: AttendanceFormatOptions = {}
): { entries: FormattedAttendanceEntry[]; text: string } {
  const artistCounts = context.artistCounts ?? buildArtistCountMap(events, context.topArtists);
  const groupStructure =
    context.groupStructure ?? inferGroupStructure(events, context.favoriteArtists ?? []);
  const resolvedContext: GroupResolutionContext = {
    favoriteArtists: context.favoriteArtists,
    topArtists: context.topArtists,
    artistCounts,
    groupStructure,
  };

  const entries = events.map((ev) => formatAttendanceEntry(ev, resolvedContext, options));
  const text = entries.map((e) => e.line).join('\n');
  return { entries, text };
}
