import type { EventernoteEvent, RankedItem } from '../types/recap';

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
 * 1. Artist from event.artists that appears in event.title (earliest position, then longest name)
 * 2. Artist from event.artists that is in favoriteArtists (highest annual count, then favorite order)
 * 3. Artist from event.artists with the highest annual count (then Eventernote listing order)
 * 4. If event.artists is empty, any favoriteArtist mentioned in event.title
 */
export function resolveEventGroupName(
  event: EventernoteEvent,
  context: GroupResolutionContext = {}
): string {
  const { favoriteArtists = [], artistCounts } = context;
  const titleLower = event.title.toLowerCase();

  if (event.artists.length === 0) {
    const titleFavoriteMatches = favoriteArtists
      .filter((name) => name.trim().length > 0 && titleLower.includes(name.toLowerCase()))
      .sort((a, b) => {
        const idxDiff = titleLower.indexOf(a.toLowerCase()) - titleLower.indexOf(b.toLowerCase());
        return idxDiff !== 0 ? idxDiff : b.length - a.length;
      });
    return titleFavoriteMatches[0] ?? '';
  }

  if (event.artists.length === 1) {
    return event.artists[0];
  }

  // 1. Artists explicitly appearing inside the event title
  const titleMatches = event.artists
    .map((name, order) => ({
      name,
      order,
      pos: titleLower.indexOf(name.toLowerCase()),
    }))
    .filter((m) => m.pos !== -1)
    .sort((a, b) => a.pos - b.pos || b.name.length - a.name.length || a.order - b.order);

  if (titleMatches.length > 0) {
    return titleMatches[0].name;
  }

  // 2. Favorite artists present in event.artists
  if (favoriteArtists.length > 0) {
    const favoriteIndex = new Map<string, number>();
    favoriteArtists.forEach((name, idx) => favoriteIndex.set(name, idx));

    const favMatches = event.artists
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
    const ranked = event.artists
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

  return event.artists[0];
}

/**
 * Strips a redundant leading group name from an event title (e.g. "日向坂46 新春ライブ" -> "新春ライブ")
 * only when followed by whitespace or a clear delimiter, and never leaves the title empty.
 */
export function stripLeadingGroupFromTitle(title: string, groupName: string): string {
  const trimmedTitle = title.trim();
  const trimmedGroup = groupName.trim();
  if (!trimmedTitle || !trimmedGroup) return trimmedTitle;

  if (!trimmedTitle.toLowerCase().startsWith(trimmedGroup.toLowerCase())) {
    return trimmedTitle;
  }

  const remainder = trimmedTitle.slice(trimmedGroup.length);
  // Require a separator right after the group name (space, fullwidth space, colon, dash, slash, dot, etc.)
  if (!/^[\s\u3000・/／\-–—:：|｜]+/.test(remainder)) {
    return trimmedTitle;
  }

  const cleaned = remainder.replace(/^[\s\u3000・/／\-–—:：|｜]+/, '').trim();
  return cleaned.length > 0 ? cleaned : trimmedTitle;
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
  const resolvedContext: GroupResolutionContext = {
    favoriteArtists: context.favoriteArtists,
    topArtists: context.topArtists,
    artistCounts,
  };

  const entries = events.map((ev) => formatAttendanceEntry(ev, resolvedContext, options));
  const text = entries.map((e) => e.line).join('\n');
  return { entries, text };
}
