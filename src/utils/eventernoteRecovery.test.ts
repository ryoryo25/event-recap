import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventernoteEvent } from '../types/recap';
import { recoverMissingEventernoteEvents, type EventernoteSliceQuery } from './eventernoteRecovery';

function makeEvent(id: number, month: number, day: number): EventernoteEvent {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    id: String(id),
    title: `サンプルイベント #${id}`,
    url: `https://www.eventernote.com/events/${id}`,
    date: `2026-${mm}-${dd}`,
    year: 2026,
    month,
    day,
    weekday: '土',
    venue: 'テスト会場',
    durationMinutes: 120,
    artists: ['サンプルグループ'],
    participantCount: 50,
  };
}

/**
 * Simulates Eventernote's server-side cache-miss bug:
 * - For `limit === 1`, always returns the exact item (and warms its cache).
 * - For `limit > 1`, omits cold-cached items in the slice and pads the tail with duplicates.
 */
function createBuggyEventernoteMock(allEvents: EventernoteEvent[], coldIds: Set<string>) {
  const cold = new Set(coldIds);
  const queries: EventernoteSliceQuery[] = [];

  const fetchSlice = async (query: EventernoteSliceQuery): Promise<EventernoteEvent[]> => {
    queries.push(query);
    const scoped = allEvents.filter(
      (ev) => ev.year === query.year && (query.month === undefined || ev.month === query.month)
    );
    const start = (query.page - 1) * query.limit;
    const slice = scoped.slice(start, start + query.limit);

    if (query.limit === 1) {
      for (const ev of slice) {
        cold.delete(ev.id);
      }
      return slice;
    }

    const warm = slice.filter((ev) => !cold.has(ev.id));
    const missingCount = slice.length - warm.length;
    if (missingCount === 0 || warm.length === 0) {
      return warm;
    }
    // Pad with duplicates of the tail warm events, mirroring Eventernote's real HTML behavior
    const padded = [...warm];
    for (let i = 0; i < missingCount; i += 1) {
      padded.push(warm[Math.max(0, warm.length - missingCount + i)] ?? warm[warm.length - 1]);
    }
    return padded;
  };

  return { fetchSlice, queries };
}

test('recoverMissingEventernoteEvents makes zero requests when initial count matches total', async () => {
  const events = [makeEvent(1, 5, 20), makeEvent(2, 5, 10)];
  let calls = 0;

  const result = await recoverMissingEventernoteEvents({
    year: 2026,
    initialEvents: events,
    pageEventTotal: 2,
    monthlyEventCounts: { 5: 2 },
    fetchSlice: async () => {
      calls += 1;
      return [];
    },
  });

  assert.equal(calls, 0);
  assert.equal(result.requestsUsed, 0);
  assert.equal(result.recoveredCount, 0);
  assert.equal(result.events.length, 2);
});

test('recoverMissingEventernoteEvents finds a single cold-cached event in a defective month in O(log N) calls', async () => {
  // 10 events in May (newest first), event #905 at index 4 is cold-cached
  const mayEvents = Array.from({ length: 10 }, (_, idx) => makeEvent(901 + idx, 5, 28 - idx));
  const coldIds = new Set(['905']);
  const mock = createBuggyEventernoteMock(mayEvents, coldIds);

  const initialEvents = mayEvents.filter((e) => !coldIds.has(e.id));
  const result = await recoverMissingEventernoteEvents({
    year: 2026,
    initialEvents,
    pageEventTotal: 10,
    monthlyEventCounts: { 5: 10 },
    fetchSlice: mock.fetchSlice,
  });

  assert.equal(result.events.length, 10);
  assert.equal(result.recoveredCount, 1);
  assert.ok(result.events.some((e) => e.id === '905'));
  assert.ok(result.requestsUsed <= 5, `expected <= 5 requests, got ${result.requestsUsed}`);
});

test('recoverMissingEventernoteEvents recovers multiple cold events across months including adjacent pair', async () => {
  const allEvents = [
    ...Array.from({ length: 10 }, (_, idx) => makeEvent(501 + idx, 5, 25 - idx)),
    ...Array.from({ length: 8 }, (_, idx) => makeEvent(601 + idx, 6, 20 - idx)),
    ...Array.from({ length: 6 }, (_, idx) => makeEvent(901 + idx, 9, 18 - idx)),
  ];
  // Two adjacent cold events in May (indices 8 & 9), plus one in September (index 0)
  const coldIds = new Set(['509', '510', '901']);
  const mock = createBuggyEventernoteMock(allEvents, coldIds);

  const initialEvents = allEvents.filter((e) => !coldIds.has(e.id));
  const result = await recoverMissingEventernoteEvents({
    year: 2026,
    initialEvents,
    pageEventTotal: 24,
    monthlyEventCounts: { 5: 10, 6: 8, 9: 6 },
    fetchSlice: mock.fetchSlice,
  });

  assert.equal(result.events.length, 24);
  assert.equal(result.recoveredCount, 3);
  for (const id of coldIds) {
    assert.ok(result.events.some((e) => e.id === id), `expected recovered event ${id}`);
  }
  // Should never query month 6 since month 6 was already complete (8/8)
  assert.equal(mock.queries.some((q) => q.month === 6), false);
});

test('recoverMissingEventernoteEvents falls back to whole-year binary search when monthly counts are unavailable', async () => {
  const allEvents = Array.from({ length: 12 }, (_, idx) => makeEvent(100 + idx, 8, 25 - idx));
  const coldIds = new Set(['107']);
  const mock = createBuggyEventernoteMock(allEvents, coldIds);

  const result = await recoverMissingEventernoteEvents({
    year: 2026,
    initialEvents: allEvents.filter((e) => !coldIds.has(e.id)),
    pageEventTotal: 12,
    monthlyEventCounts: undefined,
    fetchSlice: mock.fetchSlice,
  });

  assert.equal(result.events.length, 12);
  assert.equal(result.recoveredCount, 1);
  assert.ok(result.events.some((e) => e.id === '107'));
});

test('recoverMissingEventernoteEvents stops gracefully if a legacy proxy ignores limit', async () => {
  const allEvents = Array.from({ length: 10 }, (_, idx) => makeEvent(200 + idx, 4, 20 - idx));
  const initialEvents = allEvents.slice(0, 9);
  let calls = 0;

  const result = await recoverMissingEventernoteEvents({
    year: 2026,
    initialEvents,
    pageEventTotal: 10,
    monthlyEventCounts: { 4: 10 },
    fetchSlice: async () => {
      calls += 1;
      // Legacy proxy returns all 9 events even when limit=8 or limit=4 was requested
      return initialEvents;
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.events.length, 9);
  assert.equal(result.recoveredCount, 0);
});
