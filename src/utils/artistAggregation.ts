import type { EventernoteEvent, RankedItem } from '../types/recap';

export interface ArtistNameVariants {
  raw: string;
  base: string;
  aliases: string[];
  parenthetical: string | null;
}

export interface InferredGroupStructure {
  /** Confirmed group names detected from co-occurrence, sub-unit prefixes, or explicit member tags */
  groups: Set<string>;
  /** Maps member/sub-unit artist name -> parent group name */
  memberToGroup: Map<string, string>;
  /** Maps parent group name -> set of member/sub-unit artist names */
  groupToMembers: Map<string, Set<string>>;
  /** Raw event appearance counts before consolidation */
  rawCounts: Map<string, number>;
  /** Pairwise co-occurrence counts across the year's events */
  coCounts: Map<string, Map<string, number>>;
}

export interface ArtistAggregationResult {
  /** Primary Top Artists ranking (prioritizes registered favoriteArtists when present) */
  topArtists: RankedItem[];
  /** Pure event-count ranking (after group consolidation, without favorite-first reordering) */
  topArtistsByCount: RankedItem[];
  /** Total unique artists after group-event consolidation */
  uniqueArtistsCount: number;
  /** Consolidated appearance counts per artist */
  artistCounts: Map<string, number>;
  /** Whether any registered favorite artists were matched and prioritized */
  hasFavoriteArtistPriority: boolean;
  /** Inferred group-member relationships for reuse in event formatting */
  groupStructure: InferredGroupStructure;
  /** Per-event extracted artists (after group consolidation), aligned by index with input events */
  consolidatedEventArtists: string[][];
}

const JOINT_LIVE_SEPARATOR_RE = /(?:\s+vs\.?\s+|\s+VS\.?\s+|対バン|コラボ|2マン|ツーマン|3マン|スリーマン|×)/i;
const FESTIVAL_TITLE_RE = /(?:FES(?:TIVAL)?|フェス|フェスティバル|COLLECTION|EXPO|SUMMIT|CARNIVAL|サーキット|祭|まつり)/i;

/**
 * Extracts normalized base name and parenthetical aliases from an Eventernote artist name.
 * Examples:
 *  - "日向坂46(けやき坂46)" -> base "日向坂46", parenthetical "けやき坂46", aliases ["けやき坂46"]
 *  - "AMEFURASSHI(ex.アメフラっシ)" -> base "AMEFURASSHI", aliases ["ex.アメフラっシ", "アメフラっシ"]
 *  - "髙橋舞(≒JOY)" -> base "髙橋舞", parenthetical "≒JOY", aliases ["≒JOY"]
 */
export function getArtistNameVariants(rawName: string): ArtistNameVariants {
  const raw = rawName.trim();
  const parenMatch = raw.match(/^(.+?)\s*[（(]([^）)]+)[）)]\s*$/);
  if (!parenMatch) {
    return { raw, base: raw, aliases: [], parenthetical: null };
  }

  const base = parenMatch[1].trim();
  const inner = parenMatch[2].trim();
  const aliases: string[] = [];
  if (inner) {
    aliases.push(inner);
    const exStripped = inner.replace(/^(?:ex\.?|旧[:：]?)\s*/i, '').trim();
    if (exStripped && exStripped !== inner) {
      aliases.push(exStripped);
    }
  }

  return {
    raw,
    base: base || raw,
    aliases,
    parenthetical: inner || null,
  };
}

/**
 * Checks whether an artist name (or its base name without parenthetical alias) appears inside a title.
 * Returns the earliest match index (or -1 if not found) and matched length.
 */
export function findArtistMatchInTitle(
  title: string,
  artistName: string
): { pos: number; matchedLength: number } {
  const titleNorm = title.normalize('NFKC').toLowerCase();
  const variants = getArtistNameVariants(artistName);

  const candidates = [variants.raw];
  if (variants.base !== variants.raw && variants.base.length >= 2) {
    candidates.push(variants.base);
  }

  let bestPos = -1;
  let bestLen = 0;

  for (const candidate of candidates) {
    const candNorm = candidate.normalize('NFKC').toLowerCase();
    if (candNorm.length < 2) continue;
    const pos = titleNorm.indexOf(candNorm);
    if (pos !== -1) {
      if (bestPos === -1 || pos < bestPos || (pos === bestPos && candNorm.length > bestLen)) {
        bestPos = pos;
        bestLen = candNorm.length;
      }
    }
  }

  return { pos: bestPos, matchedLength: bestLen };
}

function isSubUnitName(candidateName: string, parentBaseName: string): boolean {
  if (parentBaseName.length < 2 || candidateName.length <= parentBaseName.length) {
    return false;
  }
  const candLower = candidateName.toLowerCase();
  const parentLower = parentBaseName.toLowerCase();
  if (!candLower.startsWith(parentLower)) return false;

  const nextChar = candidateName[parentBaseName.length];
  // e.g. "日向坂46 五期生", "日向坂46　四期生", "乃木坂46 アンダー"
  return nextChar === ' ' || nextChar === '\u3000' || nextChar === '・' || nextChar === '/';
}

function addMemberRelation(
  groupToMembers: Map<string, Set<string>>,
  memberToGroup: Map<string, string>,
  groups: Set<string>,
  groupName: string,
  memberName: string
) {
  if (groupName === memberName) return;
  groups.add(groupName);
  let set = groupToMembers.get(groupName);
  if (!set) {
    set = new Set<string>();
    groupToMembers.set(groupName, set);
  }
  set.add(memberName);
  if (!memberToGroup.has(memberName)) {
    memberToGroup.set(memberName, groupName);
  }
}

/**
 * Infers group <-> member relationships purely from the user's event data
 * (co-occurrence patterns, listing positions, title matches, explicit tags, and sub-unit names).
 */
export function inferGroupStructure(
  events: EventernoteEvent[],
  favoriteArtists: string[] = []
): InferredGroupStructure {
  const rawCounts = new Map<string, number>();
  const firstPosCounts = new Map<string, number>();
  const titleMatchCounts = new Map<string, number>();
  const titleMatchEventsByArtist = new Map<string, Set<number>>();
  const coCounts = new Map<string, Map<string, number>>();
  const groupLedCoCounts = new Map<string, Map<string, number>>();
  const eventArtistSets: Set<string>[] = [];
  const variantsCache = new Map<string, ArtistNameVariants>();

  const getVariants = (name: string): ArtistNameVariants => {
    let cached = variantsCache.get(name);
    if (!cached) {
      cached = getArtistNameVariants(name);
      variantsCache.set(name, cached);
    }
    return cached;
  };

  for (let evIdx = 0; evIdx < events.length; evIdx += 1) {
    const ev = events[evIdx];
    const uniqueArtists = Array.from(new Set(ev.artists.filter(Boolean)));
    eventArtistSets.push(new Set(uniqueArtists));

    const firstArtist = uniqueArtists[0];
    const secondArtist = uniqueArtists[1];

    // Determine which artists "lead" this event (listed first, right after own sub-unit, or named in event title)
    const leadingArtists = new Set<string>();

    for (let i = 0; i < uniqueArtists.length; i += 1) {
      const a = uniqueArtists[i];
      rawCounts.set(a, (rawCounts.get(a) ?? 0) + 1);

      let isFirstPos = false;
      if (uniqueArtists.length >= 2) {
        if (i === 0) {
          isFirstPos = true;
        } else if (i === 1 && firstArtist && isSubUnitName(firstArtist, getVariants(a).base)) {
          // e.g. ["日向坂46 五期生", "日向坂46(けやき坂46)", ...members]
          isFirstPos = true;
        } else if (
          i === 1 &&
          secondArtist === a &&
          getVariants(firstArtist).parenthetical?.toLowerCase() === getVariants(a).base.toLowerCase()
        ) {
          isFirstPos = true;
        }
      }

      if (isFirstPos) {
        firstPosCounts.set(a, (firstPosCounts.get(a) ?? 0) + 1);
        leadingArtists.add(a);
      }

      if (findArtistMatchInTitle(ev.title, a).pos !== -1) {
        titleMatchCounts.set(a, (titleMatchCounts.get(a) ?? 0) + 1);
        let evSet = titleMatchEventsByArtist.get(a);
        if (!evSet) {
          evSet = new Set<number>();
          titleMatchEventsByArtist.set(a, evSet);
        }
        evSet.add(evIdx);
        leadingArtists.add(a);
      }

      let aMap = coCounts.get(a);
      if (!aMap) {
        aMap = new Map<string, number>();
        coCounts.set(a, aMap);
      }
      for (let j = 0; j < uniqueArtists.length; j += 1) {
        if (i === j) continue;
        const b = uniqueArtists[j];
        aMap.set(b, (aMap.get(b) ?? 0) + 1);
      }
    }

    // Track co-occurrences specifically on events led by `leader` (prevents giant multi-act festivals
    // from falsely linking unrelated co-billed groups to each other)
    const isGiantNonTitleFestival =
      uniqueArtists.length > 35 && FESTIVAL_TITLE_RE.test(ev.title);

    for (const leader of leadingArtists) {
      if (isGiantNonTitleFestival && findArtistMatchInTitle(ev.title, leader).pos === -1) {
        continue;
      }
      let ledMap = groupLedCoCounts.get(leader);
      if (!ledMap) {
        ledMap = new Map<string, number>();
        groupLedCoCounts.set(leader, ledMap);
      }
      for (const other of uniqueArtists) {
        if (other === leader) continue;
        ledMap.set(other, (ledMap.get(other) ?? 0) + 1);
      }
    }
  }

  const favoriteSet = new Set(favoriteArtists.map((a) => a.trim()).filter(Boolean));
  const groups = new Set<string>();
  const memberToGroup = new Map<string, string>();
  const groupToMembers = new Map<string, Set<string>>();
  const explicitChildCount = new Map<string, number>();

  const allArtists = Array.from(rawCounts.keys());

  const countIndependentTitleMatches = (artist: string, excludingGroup: string): number => {
    const evIndices = titleMatchEventsByArtist.get(artist);
    if (!evIndices || evIndices.size === 0) return 0;
    let count = 0;
    for (const idx of evIndices) {
      if (!eventArtistSets[idx].has(excludingGroup)) {
        count += 1;
      }
    }
    return count;
  };

  // Pass 1: Explicit parenthetical member tags & sub-unit names (e.g., "髙橋舞(≒JOY)", "日向坂46 五期生")
  for (const g of allArtists) {
    const gBase = getVariants(g).base;
    if (gBase.length < 2) continue;
    const gBaseLower = gBase.toLowerCase();
    const neighbors = coCounts.get(g);
    if (!neighbors) continue;

    for (const m of neighbors.keys()) {
      if (m === g) continue;
      const mVar = getVariants(m);
      const hasParenTag = mVar.parenthetical !== null && mVar.parenthetical.toLowerCase() === gBaseLower;
      const isSubUnit = isSubUnitName(m, gBase);

      if (hasParenTag || isSubUnit) {
        addMemberRelation(groupToMembers, memberToGroup, groups, g, m);
        explicitChildCount.set(g, (explicitChildCount.get(g) ?? 0) + 1);
      }
    }
  }

  // Pass 2: Recurring co-occurrence cohort detection (multi-event groups)
  const compareGroupHeadStrength = (a: string, b: string): number => {
    const expDiff = (explicitChildCount.get(a) ?? 0) - (explicitChildCount.get(b) ?? 0);
    if (expDiff !== 0) return expDiff;
    const titleDiff = (titleMatchCounts.get(a) ?? 0) - (titleMatchCounts.get(b) ?? 0);
    if (titleDiff !== 0) return titleDiff;
    const countDiff = (rawCounts.get(a) ?? 0) - (rawCounts.get(b) ?? 0);
    if (countDiff !== 0) return countDiff;
    const firstDiff = (firstPosCounts.get(a) ?? 0) - (firstPosCounts.get(b) ?? 0);
    if (firstDiff !== 0) return firstDiff;
    return 0;
  };

  const bestCandidateForMember = new Map<
    string,
    { group: string; ratio: number; co: number; groupCount: number }
  >();

  const tentativeGroupMembers = new Map<string, Array<{ member: string; ratio: number; co: number }>>();

  for (const g of allArtists) {
    const gCount = rawCounts.get(g) ?? 0;
    if (gCount < 2) continue;

    const gTitleMatches = titleMatchCounts.get(g) ?? 0;
    const gFirstPos = firstPosCounts.get(g) ?? 0;
    const gExplicit = explicitChildCount.get(g) ?? 0;
    const gIsFav = favoriteSet.has(g);

    const isGroupCandidate =
      gTitleMatches >= 1 || gFirstPos >= 2 || gExplicit >= 1 || (gIsFav && gFirstPos >= 1);
    if (!isGroupCandidate) continue;

    const neighbors = coCounts.get(g);
    const ledNeighbors = groupLedCoCounts.get(g);
    if (!neighbors || !ledNeighbors) continue;

    const cohort: Array<{ member: string; ratio: number; co: number }> = [];

    for (const [m, co] of neighbors.entries()) {
      if (m === g || co < 2) continue;
      const ledCo = ledNeighbors.get(m) ?? 0;
      // Must co-occur on events actually led by G (not merely sharing a giant festival bill)
      if (ledCo < 2 && !(ledCo >= 1 && gTitleMatches >= 1 && co / (rawCounts.get(m) ?? 1) >= 0.8)) {
        continue;
      }

      const mCount = rawCounts.get(m) ?? 0;
      if (mCount === 0) continue;

      // Never demote an independent group that appears in event titles WITHOUT G (unless it's a sub-unit of G)
      const isSubUnit = isSubUnitName(m, getVariants(g).base);
      const mIndepTitles = countIndependentTitleMatches(m, g);
      const mTitleMatches = titleMatchCounts.get(m) ?? 0;
      if (!isSubUnit && (mIndepTitles > 0 || (mTitleMatches > 0 && mTitleMatches >= gTitleMatches))) {
        continue;
      }

      const ratio = co / mCount;
      if (ratio < 0.65) continue;

      // G must appear at least as often as M, OR G matches event titles while M has no independent title matches
      const countEligible =
        gCount >= mCount || (gTitleMatches > 0 && mIndepTitles === 0 && ratio >= 0.75);
      if (!countEligible) continue;

      if (compareGroupHeadStrength(g, m) <= 0) continue;

      cohort.push({ member: m, ratio, co });
    }

    const minCohortSize = gTitleMatches >= 1 && gFirstPos >= 1 ? 1 : 2;
    if (cohort.length >= minCohortSize || gExplicit >= 1) {
      tentativeGroupMembers.set(g, cohort);
    }
  }

  for (const [g, cohort] of tentativeGroupMembers.entries()) {
    const gCount = rawCounts.get(g) ?? 0;
    for (const { member, ratio, co } of cohort) {
      if (memberToGroup.has(member)) continue; // Keep Pass 1 explicit assignments
      const existing = bestCandidateForMember.get(member);
      if (
        !existing ||
        ratio > existing.ratio ||
        (ratio === existing.ratio && co > existing.co) ||
        (ratio === existing.ratio && co === existing.co && gCount > existing.groupCount)
      ) {
        bestCandidateForMember.set(member, { group: g, ratio, co, groupCount: gCount });
      }
    }
  }

  for (const [member, best] of bestCandidateForMember.entries()) {
    // Only protect `member` as an independent group if it has its own explicit children or independent title matches
    const isSubUnit = isSubUnitName(member, getVariants(best.group).base);
    const hasOwnIndependentGroupIdentity =
      (explicitChildCount.get(member) ?? 0) > 0 ||
      countIndependentTitleMatches(member, best.group) > 0;
    if (hasOwnIndependentGroupIdentity && !isSubUnit) {
      continue;
    }
    // If `best.group` is itself a member of a larger parent group (e.g. an idol listed first in a stage play cast),
    // do not turn that individual member into a parent group for their stage play co-stars.
    if (bestCandidateForMember.has(best.group) && (explicitChildCount.get(best.group) ?? 0) === 0 && (titleMatchCounts.get(best.group) ?? 0) === 0) {
      continue;
    }
    addMemberRelation(groupToMembers, memberToGroup, groups, best.group, member);
  }

  return {
    groups,
    memberToGroup,
    groupToMembers,
    rawCounts,
    coCounts,
  };
}

/**
 * Extracts consolidated artists for a single event.
 * - Whenever a confirmed group G is listed alongside its members/sub-units, only G is extracted.
 * - For single-group headliner events (even one-off concerts like "Creepy Nuts LIVE at TOKYO DOME"),
 *   when one group matches the title and leads the artist list without other independent acts,
 *   extracts only that group name.
 */
export function extractConsolidatedEventArtists(
  event: EventernoteEvent,
  structure: InferredGroupStructure,
  favoriteSet: Set<string>
): string[] {
  const uniqueArtists = Array.from(new Set(event.artists.filter(Boolean)));
  if (uniqueArtists.length <= 1) {
    return uniqueArtists;
  }

  const presentSet = new Set(uniqueArtists);

  // Rule A: Collapse any member/sub-unit whose parent group is also present on this event
  const suppressed = new Set<string>();
  for (const artist of uniqueArtists) {
    const parentGroup = structure.memberToGroup.get(artist);
    if (parentGroup && presentSet.has(parentGroup)) {
      suppressed.add(artist);
    }
  }

  const afterKnownGroups = uniqueArtists.filter((a) => !suppressed.has(a));
  if (afterKnownGroups.length <= 1) {
    return afterKnownGroups;
  }

  // Rule B: Single-group headliner consolidation for solo group events (including 1-off concerts)
  // Skip multi-act joint lives ("A vs B", "A × B") or giant multi-artist festivals without a single headliner
  if (
    uniqueArtists.length <= 40 &&
    !JOINT_LIVE_SEPARATOR_RE.test(event.title)
  ) {
    const titleMatched = afterKnownGroups.filter(
      (a) => findArtistMatchInTitle(event.title, a).pos !== -1
    );

    if (titleMatched.length === 1) {
      const headliner = titleMatched[0];
      const headlinerBase = getArtistNameVariants(headliner).base;
      const isConfirmedGroup = structure.groups.has(headliner);
      const isLeadingArtist =
        uniqueArtists[0] === headliner ||
        (uniqueArtists[1] === headliner && isSubUnitName(uniqueArtists[0], headlinerBase));

      // Guard against festival bills that happen to contain a short artist name in the festival name
      const isFestivalTitle = FESTIVAL_TITLE_RE.test(event.title);
      const canConsolidateOnFestival = isConfirmedGroup && isLeadingArtist;

      if ((isConfirmedGroup || isLeadingArtist) && (!isFestivalTitle || canConsolidateOnFestival)) {
        // For 2-artist events (e.g. solo host + 1 guest), only collapse if headliner is already a confirmed group
        // or the other artist is explicitly tagged as a member/sub-unit of headliner.
        const others = afterKnownGroups.filter((a) => a !== headliner);
        const allowCollapseForSize =
          uniqueArtists.length >= 3 ||
          isConfirmedGroup ||
          others.every((other) => {
            const v = getArtistNameVariants(other);
            return (
              isSubUnitName(other, headlinerBase) ||
              (v.parenthetical !== null && v.parenthetical.toLowerCase() === headlinerBase.toLowerCase())
            );
          });

        if (allowCollapseForSize) {
          // Keep any OTHER artist that is clearly an independent act (another confirmed group, a separate favorite artist
          // not belonging to headliner, or an artist appearing mostly WITHOUT headliner on >= 2 events).
          const headlinerCoMap = structure.coCounts.get(headliner);
          const preservedOthers = others.filter((other) => {
            if (structure.groups.has(other)) return true;
            if (favoriteSet.has(other)) return true;
            const otherRaw = structure.rawCounts.get(other) ?? 0;
            const coWithHeadliner = headlinerCoMap?.get(other) ?? 0;
            // If `other` appears across multiple events independently of `headliner`, preserve it as a co-act/guest
            if (otherRaw >= 2 && coWithHeadliner / otherRaw < 0.65) {
              return true;
            }
            return false;
          });

          return [headliner, ...preservedOthers];
        }
      }
    }
  }

  return afterKnownGroups;
}

/**
 * Aggregates annual artists with:
 * 1. Automatic group-event consolidation (group name extracted instead of flooding with individual members)
 * 2. Favorite-artist prioritization from the user's Eventernote profile ("お気に入りの声優/アーティスト")
 */
export function aggregateArtists(
  events: EventernoteEvent[],
  favoriteArtists: string[] = [],
  totalEvents = events.length,
  limit = 15
): ArtistAggregationResult {
  const normalizedFavorites = favoriteArtists.map((a) => a.trim()).filter(Boolean);
  const favoriteSet = new Set(normalizedFavorites);
  const favoriteOrder = new Map<string, number>();
  normalizedFavorites.forEach((name, idx) => {
    if (!favoriteOrder.has(name)) {
      favoriteOrder.set(name, idx);
    }
  });

  const groupStructure = inferGroupStructure(events, normalizedFavorites);

  const artistCounts = new Map<string, number>();
  const consolidatedEventArtists: string[][] = [];

  for (const ev of events) {
    const extracted = extractConsolidatedEventArtists(ev, groupStructure, favoriteSet);
    consolidatedEventArtists.push(extracted);
    for (const artist of extracted) {
      artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
    }
  }

  // Determine favorite priority for each consolidated artist:
  // - Direct match in favoriteArtists (priority tier 0 + favoriteOrder)
  // - Inherited match when the user favorited a member of this consolidated group (priority tier 1 + earliest member order)
  const favoriteMeta = new Map<string, { isFavorite: boolean; order: number }>();
  let matchedFavoriteCount = 0;

  for (const artist of artistCounts.keys()) {
    if (favoriteOrder.has(artist)) {
      favoriteMeta.set(artist, { isFavorite: true, order: favoriteOrder.get(artist)! });
      matchedFavoriteCount += 1;
      continue;
    }

    // Check base-name match (e.g. if spacing/parenthetical differs slightly)
    const artistBaseLower = getArtistNameVariants(artist).base.toLowerCase();
    let matchedIdx = -1;
    for (const [favName, idx] of favoriteOrder.entries()) {
      if (getArtistNameVariants(favName).base.toLowerCase() === artistBaseLower) {
        matchedIdx = idx;
        break;
      }
    }
    if (matchedIdx !== -1) {
      favoriteMeta.set(artist, { isFavorite: true, order: matchedIdx });
      matchedFavoriteCount += 1;
      continue;
    }

    // Check if any member of this consolidated group is in favoriteArtists
    const members = groupStructure.groupToMembers.get(artist);
    if (members && members.size > 0) {
      let bestMemberOrder = Number.POSITIVE_INFINITY;
      for (const m of members) {
        const order = favoriteOrder.get(m);
        if (order !== undefined && order < bestMemberOrder) {
          bestMemberOrder = order;
        }
      }
      if (Number.isFinite(bestMemberOrder)) {
        favoriteMeta.set(artist, {
          isFavorite: true,
          order: normalizedFavorites.length + bestMemberOrder,
        });
        matchedFavoriteCount += 1;
        continue;
      }
    }

    favoriteMeta.set(artist, { isFavorite: false, order: Number.POSITIVE_INFINITY });
  }

  const toRankedItem = ([name, count]: [string, number]): RankedItem => {
    const isFav = favoriteMeta.get(name)?.isFavorite ?? false;
    return {
      name,
      count,
      percentage: totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0,
      ...(isFav ? { isFavorite: true } : {}),
    };
  };

  const entries = Array.from(artistCounts.entries());

  const topArtistsByCount = [...entries]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .slice(0, limit)
    .map(toRankedItem);

  const hasFavoriteArtistPriority = matchedFavoriteCount > 0;

  const topArtists = hasFavoriteArtistPriority
    ? [...entries]
        .sort((a, b) => {
          const favA = favoriteMeta.get(a[0]);
          const favB = favoriteMeta.get(b[0]);
          const isFavA = favA?.isFavorite ? 1 : 0;
          const isFavB = favB?.isFavorite ? 1 : 0;
          if (isFavA !== isFavB) return isFavB - isFavA;
          if (b[1] !== a[1]) return b[1] - a[1];
          if (isFavA && isFavB) {
            const orderDiff = (favA?.order ?? 0) - (favB?.order ?? 0);
            if (orderDiff !== 0) return orderDiff;
          }
          return a[0].localeCompare(b[0], 'ja');
        })
        .slice(0, limit)
        .map(toRankedItem)
    : topArtistsByCount;

  return {
    topArtists,
    topArtistsByCount,
    uniqueArtistsCount: artistCounts.size,
    artistCounts,
    hasFavoriteArtistPriority,
    groupStructure,
    consolidatedEventArtists,
  };
}
