import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventernoteEvent } from '../types/recap';
import {
  buildAttendanceList,
  formatAttendanceEntry,
  formatMonthDay,
  resolveEventGroupName,
  resolveEventGroupNames,
  stripLeadingGroupFromTitle,
} from './attendanceListFormatter';
import { inferGroupStructure } from './artistAggregation';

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

test('resolveEventGroupNames extracts multiple groups from joint live titles including fullwidth/halfwidth variants', () => {
  const jointLive = makeEvent({
    id: '10',
    month: 1,
    day: 24,
    date: '2026-01-24',
    title: 'LAWSON 50th Anniversary presents ＝LOVE・≠ME・≒JOY Special LIVE',
    artists: ['=LOVE', '≠ME', '≒JOY', '大谷映美里', '冨田菜々風', '逢田珠里依'],
  });

  const groups = resolveEventGroupNames(jointLive, {
    favoriteArtists: ['≠ME', '≒JOY'],
  });
  assert.deepEqual(groups, ['=LOVE', '≠ME', '≒JOY']);

  const entry = formatAttendanceEntry(jointLive, {
    favoriteArtists: ['≠ME', '≒JOY'],
  });
  assert.deepEqual(entry.groupNames, ['=LOVE', '≠ME', '≒JOY']);
  assert.equal(entry.groupName, '=LOVE / ≠ME / ≒JOY');
  assert.equal(
    entry.line,
    '01/24 =LOVE / ≠ME / ≒JOY LAWSON 50th Anniversary presents ＝LOVE・≠ME・≒JOY Special LIVE'
  );

  const singleOnly = formatAttendanceEntry(
    jointLive,
    { favoriteArtists: ['≠ME', '≒JOY'] },
    { multiGroup: false }
  );
  assert.deepEqual(singleOnly.groupNames, ['=LOVE']);
  assert.equal(singleOnly.groupName, '=LOVE');
});

test('resolveEventGroupNames extracts multiple favorite groups on large festivals without dumping unrelated acts', () => {
  const events: EventernoteEvent[] = [
    makeEvent({
      id: '1',
      title: '≠ME ツアー 昼',
      artists: ['≠ME', '冨田菜々風', '蟹沢萌子'],
    }),
    makeEvent({
      id: '2',
      title: '≠ME ツアー 夜',
      artists: ['≠ME', '冨田菜々風', '蟹沢萌子'],
    }),
    makeEvent({
      id: '3',
      title: '≒JOY ツアー 昼',
      artists: ['≒JOY', '逢田珠里依', '天野香乃愛'],
    }),
    makeEvent({
      id: '4',
      title: '≒JOY ツアー 夜',
      artists: ['≒JOY', '逢田珠里依', '天野香乃愛'],
    }),
    makeEvent({
      id: '5',
      month: 8,
      day: 8,
      date: '2026-08-08',
      title: 'LuckyFes’26 DAY1',
      artists: [
        'ロックバンドA',
        'ロックバンドB',
        'ロックバンドC',
        '≒JOY',
        '逢田珠里依',
        '≠ME',
        '冨田菜々風',
        'アイドルD',
      ],
    }),
  ];

  const favoriteArtists = ['≠ME', '≒JOY', '冨田菜々風'];
  const groupStructure = inferGroupStructure(events, favoriteArtists);
  const artistCounts = new Map([
    ['≠ME', 3],
    ['≒JOY', 3],
    ['ロックバンドA', 1],
  ]);

  const festivalGroups = resolveEventGroupNames(events[4], {
    favoriteArtists,
    artistCounts,
    groupStructure,
  });
  assert.deepEqual(festivalGroups, ['≠ME', '≒JOY']);

  // Solo group tour still collapses members to just the single group name
  const soloTourGroups = resolveEventGroupNames(events[0], {
    favoriteArtists,
    artistCounts,
    groupStructure,
  });
  assert.deepEqual(soloTourGroups, ['≠ME']);

  const bracketed = formatAttendanceEntry(
    events[4],
    { favoriteArtists, artistCounts, groupStructure },
    { bracketGroup: true }
  );
  assert.equal(bracketed.line, '08/08 [≠ME / ≒JOY] LuckyFes’26 DAY1');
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
