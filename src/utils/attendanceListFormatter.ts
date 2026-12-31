import type { EventernoteEvent, RankedItem } from '../types/recap';
import {
  extractConsolidatedEventArtists,
  findArtistMatchInTitle,
  getArtistNameVariants,
  inferGroupStructure,
  type InferredGroupStructure,
} from './artistAggregation';

export interface AttendanceFormatOptions {
  /** Wrap group name(s) in square brackets: MM/dd [グループ名] イベント名 */
  bracketGroup?: boolean;
  /** Strip redundant leading group name from the event title when it already starts with the single group name */
  deduplicateTitlePrefix?: boolean;
  /** Include multiple groups/artists for joint lives & multi-group festivals (defaults to true) */
  multiGroup?: boolean;
  /** Maximum number of groups to display when multiGroup is enabled (defaults to 5) */
  maxGroups?: number;
  /** Separator used between multiple groups (defaults to ' / ') */
  groupSeparator?: string;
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
  /** Resolved list of group/artist names (1 or more when multiGroup is enabled) */
  groupNames: string[];
  /** Joined display string for the group column (e.g. "櫻坂46 / 日向坂46(けやき坂46)") */
  groupName: string;
  displayTitle: string;
  line: string;
}

const DEFAULT_MAX_MULTI_GROUPS = 5;
const DEFAULT_GROUP_SEPARATOR = ' / ';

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

function buildFavoriteLookup(
  favoriteArtists: string[],
  groupStructure?: InferredGroupStructure
): Map<string, number> {
  const favoriteIndex = new Map<string, number>();
  const normalized = favoriteArtists.map((a) => a.trim()).filter(Boolean);
  normalized.forEach((name, idx) => {
    if (!favoriteIndex.has(name)) {
      favoriteIndex.set(name, idx);
    }
  });

  if (groupStructure) {
    // Inherit favorite status for parent groups when the user favorited one of their members
    for (const [groupName, members] of groupStructure.groupToMembers.entries()) {
      if (favoriteIndex.has(groupName)) continue;
      let bestMemberIdx = Number.POSITIVE_INFINITY;
      for (const m of members) {
        const idx = favoriteIndex.get(m);
        if (idx !== undefined && idx < bestMemberIdx) {
          bestMemberIdx = idx;
        }
      }
      if (Number.isFinite(bestMemberIdx)) {
        favoriteIndex.set(groupName, normalized.length + bestMemberIdx);
      }
    }
  }

  return favoriteIndex;
}

function getFavoriteOrderForArtist(
  artist: string,
  favoriteIndex: Map<string, number>
): number | undefined {
  const direct = favoriteIndex.get(artist);
  if (direct !== undefined) return direct;

  const baseNorm = getArtistNameVariants(artist).base.normalize('NFKC').toLowerCase();
  for (const [favName, idx] of favoriteIndex.entries()) {
    if (getArtistNameVariants(favName).base.normalize('NFKC').toLowerCase() === baseNorm) {
      return idx;
    }
  }
  return undefined;
}

/**
 * Resolves one or more primary group / artist names for an event.
 *
 * Priority:
 * 1. Consolidate individual members into their parent group via `extractConsolidatedEventArtists`.
 * 2. Include all consolidated artists explicitly named in `event.title` (in title order) —
 *    handles joint lives like "＝LOVE・≠ME・≒JOY Special LIVE" or "櫻坂46 / 日向坂46".
 * 3. Include all favorite artists/groups present in the consolidated pool (ordered by annual count,
 *    then favorite order) — handles festivals like LuckyFes / Idol Valentine Fes cleanly without
 *    dumping dozens of unrelated acts.
 * 4. If neither title matches nor favorites exist:
 *    - Prefer recurring artists (annual count >= 2) or multiple confirmed groups (up to `maxGroups`),
 *    - Otherwise fall back to the single highest-frequency / first-listed consolidated artist.
 */
export function resolveEventGroupNames(
  event: EventernoteEvent,
  context: GroupResolutionContext = {},
  maxGroups = DEFAULT_MAX_MULTI_GROUPS
): string[] {
  const limit = Math.max(1, Math.trunc(maxGroups));
  const { favoriteArtists = [], artistCounts, groupStructure } = context;

  if (event.artists.length === 0) {
    const titleFavoriteMatches = favoriteArtists
      .map((name) => {
        const match = findArtistMatchInTitle(event.title, name);
        return { name, pos: match.pos, matchedLength: match.matchedLength };
      })
      .filter((m) => m.pos !== -1)
      .sort((a, b) => a.pos - b.pos || b.matchedLength - a.matchedLength)
      .map((m) => m.name);

    return Array.from(new Set(titleFavoriteMatches)).slice(0, limit);
  }

  if (event.artists.length === 1) {
    return [event.artists[0]];
  }

  const favoriteSet = new Set(favoriteArtists.map((a) => a.trim()).filter(Boolean));
  const candidateArtists = groupStructure
    ? extractConsolidatedEventArtists(event, groupStructure, favoriteSet)
    : Array.from(new Set(event.artists.filter(Boolean)));

  if (candidateArtists.length === 1) {
    return [candidateArtists[0]];
  }

  const pool = candidateArtists.length > 0 ? candidateArtists : event.artists;
  const selected: string[] = [];
  const selectedSet = new Set<string>();
  const addUnique = (name: string) => {
    if (!name || selectedSet.has(name) || selected.length >= limit) return;
    // Avoid adding a member if their parent group is already selected
    const parent = groupStructure?.memberToGroup.get(name);
    if (parent && selectedSet.has(parent)) return;
    selectedSet.add(name);
    selected.push(name);
  };

  // 1. Artists explicitly appearing inside the event title (matches base name & NFKC variants)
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

  // Also check raw event.artists for any group explicitly named in title (e.g. fullwidth/halfwidth match)
  const titleMatchedRawGroups =
    event.artists.length > pool.length
      ? Array.from(new Set(event.artists))
          .filter((name) => !pool.includes(name) && !groupStructure?.memberToGroup.has(name))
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
      : [];

  const combinedTitleMatches = [...titleMatches, ...titleMatchedRawGroups].sort(
    (a, b) => a.pos - b.pos || b.matchedLength - a.matchedLength || a.order - b.order
  );

  for (const match of combinedTitleMatches) {
    addUnique(match.name);
  }

  // 2. Favorite artists / groups present in the consolidated pool
  if (favoriteArtists.length > 0 && selected.length < limit) {
    const favoriteIndex = buildFavoriteLookup(favoriteArtists, groupStructure);
    const favMatches = pool
      .map((name) => ({
        name,
        favOrder: getFavoriteOrderForArtist(name, favoriteIndex),
        count: artistCounts?.get(name) ?? 0,
      }))
      .filter((item): item is { name: string; favOrder: number; count: number } => item.favOrder !== undefined)
      .sort((a, b) => b.count - a.count || a.favOrder - b.favOrder);

    for (const item of favMatches) {
      addUnique(item.name);
    }
  }

  if (selected.length > 0) {
    return selected;
  }

  // 3. Fallback when neither title matches nor favorites exist:
  //    Prefer multiple confirmed groups or recurring artists (count >= 2) if present, else top 1.
  const rankedPool = pool
    .map((name, order) => ({
      name,
      order,
      count: artistCounts?.get(name) ?? 0,
      isGroup: groupStructure?.groups.has(name) ?? false,
    }))
    .sort((a, b) => b.count - a.count || Number(b.isGroup) - Number(a.isGroup) || a.order - b.order);

  if (limit > 1) {
    const recurring = rankedPool.filter((item) => item.count >= 2);
    if (recurring.length >= 2) {
      for (const item of recurring) {
        addUnique(item.name);
      }
      if (selected.length > 0) return selected;
    }

    const confirmedGroups = rankedPool.filter((item) => item.isGroup);
    if (confirmedGroups.length >= 2) {
      for (const item of confirmedGroups) {
        addUnique(item.name);
      }
      if (selected.length > 0) return selected;
    }
  }

  if (rankedPool[0]) {
    addUnique(rankedPool[0].name);
  }
  return selected;
}

/**
 * Resolves the single primary group / artist name for an event.
 */
export function resolveEventGroupName(
  event: EventernoteEvent,
  context: GroupResolutionContext = {}
): string {
  return resolveEventGroupNames(event, context, 1)[0] ?? '';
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
  const {
    bracketGroup = false,
    deduplicateTitlePrefix = true,
    multiGroup = true,
    maxGroups = DEFAULT_MAX_MULTI_GROUPS,
    groupSeparator = DEFAULT_GROUP_SEPARATOR,
  } = options;

  const mmdd = formatMonthDay(event.month, event.day);
  const effectiveMaxGroups = multiGroup ? Math.max(1, maxGroups) : 1;
  const groupNames = resolveEventGroupNames(event, context, effectiveMaxGroups);
  const groupName = groupNames.join(groupSeparator);

  // Only strip leading group prefix when a single group is shown, so multi-group titles
  // like "齊藤京子×ヒコロヒー..." are never partially mangled.
  const displayTitle =
    deduplicateTitlePrefix && groupNames.length === 1 && groupNames[0]
      ? stripLeadingGroupFromTitle(event.title, groupNames[0])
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
    groupNames,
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
