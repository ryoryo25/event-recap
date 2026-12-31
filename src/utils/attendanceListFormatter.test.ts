import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventernoteEvent } from '../types/recap';
import {
  buildAttendanceList,
  formatAttendanceEntry,
  formatMonthDay,
  resolveEventGroupName,
  stripLeadingGroupFromTitle,
} from './attendanceListFormatter';

function makeEvent(partial: Partial<EventernoteEvent>): EventernoteEvent {
  return {
    id: '1',
    title: 'サンプルイベント',
    url: 'https://www.eventernote.com/events/1',
    date: '2026-01-05',
    year: 2026,
    month: 1,
    day: 5,
    weekday: '月',
    venue: '横浜アリーナ',
    durationMinutes: 150,
    artists: [],
    participantCount: 100,
    ...partial,
  };
}

test('formatMonthDay zero-pads single-digit months and days', () => {
  assert.equal(formatMonthDay(1, 5), '01/05');
  assert.equal(formatMonthDay(12, 25), '12/25');
});

test('resolveEventGroupName prioritizes artist matching event title over member ordering', () => {
  const ev = makeEvent({
    title: '日向坂46 新春スペシャルライブ 2026 DAY1',
    artists: ['河田陽菜', '佐々木美玲', '日向坂46'],
  });
  assert.equal(resolveEventGroupName(ev), '日向坂46');
});

test('resolveEventGroupName falls back to favorite/most-frequent group when title omits group name', () => {
  const ev = makeEvent({
    title: 'ひな誕祭 2026 DAY1',
    artists: ['河田陽菜', '日向坂46', '正源司陽子'],
  });
  const artistCounts = new Map([
    ['日向坂46', 12],
    ['河田陽菜', 6],
    ['正源司陽子', 5],
  ]);
  assert.equal(
    resolveEventGroupName(ev, {
      favoriteArtists: ['河田陽菜', '日向坂46'],
      artistCounts,
    }),
    '日向坂46'
  );
});

test('stripLeadingGroupFromTitle removes duplicate leading group name safely', () => {
  assert.equal(
    stripLeadingGroupFromTitle('日向坂46 新春スペシャルライブ 2026 DAY1', '日向坂46'),
    '新春スペシャルライブ 2026 DAY1'
  );
  assert.equal(
    stripLeadingGroupFromTitle('ひな誕祭 2026 DAY1', '日向坂46'),
    'ひな誕祭 2026 DAY1'
  );
  assert.equal(stripLeadingGroupFromTitle('日向坂46', '日向坂46'), '日向坂46');
  assert.equal(
    stripLeadingGroupFromTitle('≠ME：特別公演', '≠ME'),
    '特別公演'
  );
});

test('formatAttendanceEntry supports default, bracketed, non-deduplicated, and empty-artist cases', () => {
  const ev = makeEvent({
    month: 4,
    day: 4,
    date: '2026-04-04',
    title: '日向坂46 ひな誕祭 2026 DAY1',
    artists: ['日向坂46', '河田陽菜'],
  });

  assert.equal(
    formatAttendanceEntry(ev).line,
    '04/04 日向坂46 ひな誕祭 2026 DAY1'
  );
  assert.equal(
    formatAttendanceEntry(ev, {}, { bracketGroup: true }).line,
    '04/04 [日向坂46] ひな誕祭 2026 DAY1'
  );
  assert.equal(
    formatAttendanceEntry(ev, {}, { deduplicateTitlePrefix: false }).line,
    '04/04 日向坂46 日向坂46 ひな誕祭 2026 DAY1'
  );

  const noArtistEv = makeEvent({
    month: 8,
    day: 26,
    date: '2026-08-26',
    title: '夏のトーク＆ライブイベント',
    artists: [],
  });
  assert.equal(formatAttendanceEntry(noArtistEv).line, '08/26 夏のトーク＆ライブイベント');
  assert.equal(
    formatAttendanceEntry(noArtistEv, {}, { bracketGroup: true }).line,
    '08/26 夏のトーク＆ライブイベント'
  );
});

test('buildAttendanceList joins all events into newline-separated MM/dd lines', () => {
  const events = [
    makeEvent({
      id: '1',
      month: 1,
      day: 11,
      date: '2026-01-11',
      title: '日向坂46 新春スペシャルライブ',
      artists: ['日向坂46'],
    }),
    makeEvent({
      id: '2',
      month: 2,
      day: 22,
      date: '2026-02-22',
      title: '7th Anniversary Concert',
      artists: ['≠ME'],
    }),
  ];

  const { entries, text } = buildAttendanceList(events);
  assert.equal(entries.length, 2);
  assert.equal(
    text,
    '01/11 日向坂46 新春スペシャルライブ\n02/22 ≠ME 7th Anniversary Concert'
  );
});
