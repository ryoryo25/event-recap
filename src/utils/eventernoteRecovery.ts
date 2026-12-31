import type { EventernoteEvent } from '../types/recap';
import { deduplicateEvents } from './eventernoteShared';

export interface EventernoteSliceQuery {
  year: number;
  month?: number;
  limit: number;
  page: number;
}

export interface RecoverMissingEventsOptions {
  year: number;
  initialEvents: EventernoteEvent[];
  pageEventTotal: number | null;
  monthlyEventCounts?: Record<number, number>;
  fetchSlice: (query: EventernoteSliceQuery) => Promise<EventernoteEvent[]>;
  maxRequests?: number;
}

export interface RecoverMissingEventsResult {
  events: EventernoteEvent[];
  recoveredCount: number;
  requestsUsed: number;
}

const DEFAULT_MAX_RECOVERY_REQUESTS = 40;

function eventKey(ev: EventernoteEvent): string {
  return `${ev.id}-${ev.date}-${ev.title}`;
}

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) {
    p *= 2;
  }
  return p;
}

function sortEventsNewestFirst(events: EventernoteEvent[]): EventernoteEvent[] {
  return [...events].sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    const startA = a.startTime ?? a.openTime ?? '';
    const startB = b.startTime ?? b.openTime ?? '';
    if (startA !== startB) return startB.localeCompare(startA);
    return b.id.localeCompare(a.id);
  });
}

/**
 * Recovers events omitted by Eventernote's server-side list cache bug.
 *
 * When an event's server-side cache entry is cold on Eventernote, list endpoints
 * (`?year=YYYY&limit=1000` or `?year=YYYY&month=M`) still report the accurate total
 * in `<title>` and the sidebar calendar, but omit cold-cached event(s) and pad the
 * tail of the HTML list with duplicate `<li>` items. Querying a single-item slice
 * (`limit=1&page=P`) bypasses the multi-get omission and returns the missing event.
 *
 * Using power-of-2 binary search scoped to only defective months (or the full year
 * as fallback) locates each missing event in O(log N) requests, and performs 0
 * extra requests whenever the initial fetch is already complete.
 */
export async function recoverMissingEventernoteEvents(
  options: RecoverMissingEventsOptions
): Promise<RecoverMissingEventsResult> {
  const {
    year,
    initialEvents,
    pageEventTotal,
    monthlyEventCounts,
    fetchSlice,
    maxRequests = DEFAULT_MAX_RECOVERY_REQUESTS,
  } = options;

  const uniqueByKey = new Map<string, EventernoteEvent>();
  for (const ev of deduplicateEvents(initialEvents)) {
    if (ev.year === year) {
      uniqueByKey.set(eventKey(ev), ev);
    }
  }

  const initialCount = uniqueByKey.size;

  const monthlyExpectedSum = monthlyEventCounts
    ? Object.values(monthlyEventCounts).reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
    : 0;
  const expectedTotal = Math.max(pageEventTotal ?? 0, monthlyExpectedSum);

  // Fast path: nothing missing!
  if (expectedTotal <= 0 || uniqueByKey.size >= expectedTotal) {
    return {
      events: sortEventsNewestFirst(Array.from(uniqueByKey.values())),
      recoveredCount: 0,
      requestsUsed: 0,
    };
  }

  let requestsUsed = 0;
  let proxyUnsupported = false;

  const addEvents = (
    incoming: EventernoteEvent[],
    scopeMonth?: number
  ): { uniqueInSlice: number; newlyAdded: number } => {
    const sliceSeen = new Set<string>();
    let newlyAdded = 0;
    for (const ev of incoming) {
      if (ev.year !== year) continue;
      if (scopeMonth !== undefined && ev.month !== scopeMonth) continue;
      const key = eventKey(ev);
      sliceSeen.add(key);
      if (!uniqueByKey.has(key)) {
        uniqueByKey.set(key, ev);
        newlyAdded += 1;
      }
    }
    return { uniqueInSlice: sliceSeen.size, newlyAdded };
  };

  const countInScope = (scopeMonth?: number): number => {
    if (scopeMonth === undefined) return uniqueByKey.size;
    let count = 0;
    for (const ev of uniqueByKey.values()) {
      if (ev.month === scopeMonth) count += 1;
    }
    return count;
  };

  const safeFetchSlice = async (
    query: EventernoteSliceQuery
  ): Promise<EventernoteEvent[] | null> => {
    if (proxyUnsupported || requestsUsed >= maxRequests) {
      return null;
    }
    requestsUsed += 1;
    try {
      const rows = await fetchSlice(query);
      // Detect a legacy proxy/worker that ignores the `limit` param and returns the full list
      if (rows.length > query.limit) {
        proxyUnsupported = true;
        return null;
      }
      return rows;
    } catch {
      return null;
    }
  };

  const searchRange = async (
    scopeMonth: number | undefined,
    totalInScope: number,
    startIdx: number,
    span: number,
    missingBudget: number
  ): Promise<void> => {
    if (
      proxyUnsupported ||
      requestsUsed >= maxRequests ||
      missingBudget <= 0 ||
      startIdx >= totalInScope ||
      countInScope(scopeMonth) >= totalInScope
    ) {
      return;
    }

    // Leaf: fetch the exact single item (`limit=1`)
    if (span === 1) {
      const rows = await safeFetchSlice({
        year,
        month: scopeMonth,
        limit: 1,
        page: startIdx + 1,
      });
      if (rows) {
        addEvents(rows, scopeMonth);
      }
      return;
    }

    const half = span / 2;

    // Right half is out of bounds -> narrow directly without an extra HTTP call
    if (startIdx + half >= totalInScope) {
      await searchRange(scopeMonth, totalInScope, startIdx, half, missingBudget);
      return;
    }

    // Pair of two leaves (`span === 2`, `half === 1`)
    if (half === 1) {
      const leftRows = await safeFetchSlice({
        year,
        month: scopeMonth,
        limit: 1,
        page: startIdx + 1,
      });
      let remaining = missingBudget;
      if (leftRows) {
        const { newlyAdded } = addEvents(leftRows, scopeMonth);
        remaining = Math.max(0, remaining - newlyAdded);
      }
      if (
        remaining > 0 &&
        !proxyUnsupported &&
        requestsUsed < maxRequests &&
        countInScope(scopeMonth) < totalInScope
      ) {
        const rightRows = await safeFetchSlice({
          year,
          month: scopeMonth,
          limit: 1,
          page: startIdx + 2,
        });
        if (rightRows) {
          addEvents(rightRows, scopeMonth);
        }
      }
      return;
    }

    // General internal node: probe left half first (`limit = half`)
    const leftPage = Math.floor(startIdx / half) + 1;
    const leftRows = await safeFetchSlice({
      year,
      month: scopeMonth,
      limit: half,
      page: leftPage,
    });
    if (!leftRows) {
      return;
    }

    const { uniqueInSlice: leftUnique, newlyAdded: leftNewlyAdded } = addEvents(
      leftRows,
      scopeMonth
    );
    const leftMissing = Math.max(0, half - leftUnique);

    if (leftMissing > 0) {
      await searchRange(scopeMonth, totalInScope, startIdx, half, leftMissing);
    }

    const rightMissing = Math.max(0, missingBudget - leftMissing - leftNewlyAdded);
    if (
      rightMissing > 0 &&
      !proxyUnsupported &&
      requestsUsed < maxRequests &&
      countInScope(scopeMonth) < totalInScope
    ) {
      await searchRange(scopeMonth, totalInScope, startIdx + half, half, rightMissing);
    }
  };

  // Phase 1: Pinpoint defective months using Eventernote's sidebar monthly totals
  if (monthlyEventCounts) {
    const defectiveMonths = Object.entries(monthlyEventCounts)
      .map(([mStr, expected]) => ({
        month: Number.parseInt(mStr, 10),
        expected,
      }))
      .filter(({ month, expected }) => month >= 1 && month <= 12 && expected > 0)
      .sort((a, b) => a.month - b.month);

    for (const { month, expected } of defectiveMonths) {
      if (proxyUnsupported || requestsUsed >= maxRequests) break;
      const missingInMonth = expected - countInScope(month);
      if (missingInMonth <= 0) continue;

      const rootSpan = nextPowerOfTwo(expected);
      await searchRange(month, expected, 0, rootSpan, missingInMonth);
    }
  }

  // Phase 2: Whole-year fallback if sidebar monthly counts were unavailable or incomplete
  if (
    !proxyUnsupported &&
    requestsUsed < maxRequests &&
    pageEventTotal !== null &&
    uniqueByKey.size < pageEventTotal
  ) {
    const missingInYear = pageEventTotal - uniqueByKey.size;
    const rootSpan = nextPowerOfTwo(pageEventTotal);
    await searchRange(undefined, pageEventTotal, 0, rootSpan, missingInYear);
  }

  const finalEvents = sortEventsNewestFirst(Array.from(uniqueByKey.values()));
  return {
    events: finalEvents,
    recoveredCount: Math.max(0, finalEvents.length - initialCount),
    requestsUsed,
  };
}
