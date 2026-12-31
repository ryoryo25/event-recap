import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EventernoteEvent, EventernoteUserProfile } from '../types/recap';
import {
  aggregateArtists,
  findArtistMatchInTitle,
  getArtistNameVariants,
} from './artistAggregation';
import { computeRecapAnalytics } from './recapAnalytics';
import { buildAttendanceList, stripLeadingGroupFromTitle } from './attendanceListFormatter';

function makeEvent(overrides: Partial<EventernoteEvent> & { id: string; title: string; artists: string[] }): EventernoteEvent {
  return {
    id: overrides.id,
    title: overrides.title,
    url: `https://www.eventernote.com/events/${overrides.id}`,
    date: overrides.date ?? '2025-05-01',
    year: overrides.year ?? 2025,
    month: overrides.month ?? 5,
    day: overrides.day ?? 1,
    weekday: overrides.weekday ?? '土',
    venue: overrides.venue ?? 'Kアリーナ横浜',
    durationMinutes: overrides.durationMinutes ?? 150,
    artists: overrides.artists,
    participantCount: overrides.participantCount ?? 100,
  };
}

describe('artistAggregation — name variants & title matching', () => {
  it('extracts base name and parenthetical aliases', () => {
    const v1 = getArtistNameVariants('日向坂46(けやき坂46)');
    assert.equal(v1.base, '日向坂46');
    assert.equal(v1.parenthetical, 'けやき坂46');
    assert.deepEqual(v1.aliases, ['けやき坂46']);

    const v2 = getArtistNameVariants('AMEFURASSHI(ex.アメフラっシ)');
    assert.equal(v2.base, 'AMEFURASSHI');
    assert.ok(v2.aliases.includes('アメフラっシ'));

    const match = findArtistMatchInTitle('日向坂46 ARENA TOUR 2025', '日向坂46(けやき坂46)');
    assert.equal(match.pos, 0);
    assert.equal(match.matchedLength, '日向坂46'.length);
  });

  it('strips parenthetical group alias prefix cleanly in attendanceListFormatter', () => {
    assert.equal(
      stripLeadingGroupFromTitle('日向坂46 ARENA TOUR 2025', '日向坂46(けやき坂46)'),
      'ARENA TOUR 2025'
    );
    assert.equal(
      stripLeadingGroupFromTitle('日向坂46『6回目のひな誕祭』DAY1', '日向坂46(けやき坂46)'),
      '『6回目のひな誕祭』DAY1'
    );
  });
});

describe('artistAggregation — group event consolidation & favorite priority', () => {
  const notEqualMeMembers = [
    '尾木波菜',
    '落合希来里',
    '蟹沢萌子',
    '河口夏音',
    '冨田菜々風',
    '本田珠由記',
  ];

  const hinataMembers = [
    '金村美玖',
    '河田陽菜',
    '小坂菜緒',
    '松田好花',
    '正源司陽子',
  ];

  it('consolidates group-wide events under the group name while preserving member solo events', () => {
    const events: EventernoteEvent[] = [
      makeEvent({
        id: '1',
        title: '≠ME 全国ツアー2025 東京公演 昼の部',
        artists: ['≠ME', ...notEqualMeMembers],
      }),
      makeEvent({
        id: '2',
        title: '≠ME 全国ツアー2025 東京公演 夜の部',
        artists: ['≠ME', ...notEqualMeMembers],
      }),
      makeEvent({
        id: '3',
        title: '≠ME 6th ANNIVERSARY PREMIUM CONCERT',
        artists: ['≠ME', ...notEqualMeMembers],
      }),
      // Member solo stage event WITHOUT the group -> must still count the member!
      makeEvent({
        id: '4',
        title: '舞台『賭ケグルイ』',
        artists: ['蟹沢萌子', '朝倉ふゆな', '佐竹桃華'],
      }),
      // Group event whose title does NOT contain the group name (e.g. handshake / meet & greet)
      makeEvent({
        id: '5',
        title: '14thシングル『Love yourself!』リアルミート＆グリート',
        artists: ['日向坂46(けやき坂46)', ...hinataMembers],
      }),
      makeEvent({
        id: '6',
        title: '日向坂46 ARENA TOUR 2025 DAY1',
        artists: ['日向坂46(けやき坂46)', ...hinataMembers],
      }),
      makeEvent({
        id: '7',
        title: '日向坂46 五期生 「おもてなし会」',
        artists: ['日向坂46 五期生', '日向坂46(けやき坂46)', '大野愛実', '鶴崎仁香'],
      }),
      // One-off group concert (single event in the year)
      makeEvent({
        id: '8',
        title: 'Creepy Nuts LIVE at TOKYO DOME',
        artists: ['Creepy Nuts', 'R-指定(ラッパー)', 'DJ松永'],
      }),
    ];

    const result = aggregateArtists(events, ['日向坂46(けやき坂46)', '≠ME', '冨田菜々風'], events.length, 15);

    assert.equal(result.artistCounts.get('≠ME'), 3);
    assert.equal(result.artistCounts.get('日向坂46(けやき坂46)'), 3);
    assert.equal(result.artistCounts.get('Creepy Nuts'), 1);

    // Individual members must NOT be counted for group-wide events
    assert.equal(result.artistCounts.get('尾木波菜'), undefined);
    assert.equal(result.artistCounts.get('冨田菜々風'), undefined);
    assert.equal(result.artistCounts.get('金村美玖'), undefined);
    assert.equal(result.artistCounts.get('日向坂46 五期生'), undefined);
    assert.equal(result.artistCounts.get('R-指定(ラッパー)'), undefined);
    assert.equal(result.artistCounts.get('DJ松永'), undefined);

    // Solo event of a group member IS preserved
    assert.equal(result.artistCounts.get('蟹沢萌子'), 1);

    // Favorites rank at the very top
    assert.equal(result.topArtists[0].name, '日向坂46(けやき坂46)');
    assert.equal(result.topArtists[0].isFavorite, true);
    assert.equal(result.topArtists[1].name, '≠ME');
    assert.equal(result.topArtists[1].isFavorite, true);
  });

  it('prioritizes registered favoriteArtists ahead of higher-count non-favorite festival acts', () => {
    const events: EventernoteEvent[] = [
      makeEvent({
        id: 'f1',
        title: 'SUMMER IDOL FES DAY1',
        artists: ['Aグループ', 'Bグループ', 'Cグループ', 'お気に入り推し'],
      }),
      makeEvent({
        id: 'f2',
        title: 'AUTUMN IDOL FES DAY2',
        artists: ['Aグループ', 'Bグループ', 'Dグループ'],
      }),
      makeEvent({
        id: 'f3',
        title: 'WINTER IDOL FES DAY3',
        artists: ['Aグループ', 'Eグループ'],
      }),
      makeEvent({
        id: 's1',
        title: 'もうひとりの推し トークショー',
        artists: ['もうひとりの推し'],
      }),
    ];

    const profile: EventernoteUserProfile = {
      userId: 'tester',
      displayName: 'Tester',
      totalAllTimeEvents: 10,
      favoriteArtists: ['お気に入り推し', 'もうひとりの推し'],
      availableYears: [2025],
    };

    const analytics = computeRecapAnalytics(events, 2025, profile);

    assert.equal(analytics.hasFavoriteArtistPriority, true);
    // Registered favorites come first even though Aグループ appeared at 3 festivals
    assert.equal(analytics.topArtists[0].name, 'お気に入り推し');
    assert.equal(analytics.topArtists[0].isFavorite, true);
    assert.equal(analytics.topArtists[1].name, 'もうひとりの推し');
    assert.equal(analytics.topArtists[1].isFavorite, true);
    assert.equal(analytics.topArtists[2].name, 'Aグループ');
    assert.equal(analytics.topArtists[2].isFavorite, undefined);

    // Pure count-ordered ranking still puts Aグループ first
    assert.equal(analytics.topArtistsByCount?.[0].name, 'Aグループ');
    assert.equal(analytics.topArtistsByCount?.[0].count, 3);
  });

  it('does not collapse unrelated co-billed groups on multi-act festivals', () => {
    const events: EventernoteEvent[] = [
      makeEvent({
        id: 'g1',
        title: '≠ME ツアー 東京',
        artists: ['≠ME', '尾木波菜', '落合希来里', '蟹沢萌子'],
      }),
      makeEvent({
        id: 'g2',
        title: '≠ME ツアー 大阪',
        artists: ['≠ME', '尾木波菜', '落合希来里', '蟹沢萌子'],
      }),
      makeEvent({
        id: 'fest1',
        title: 'IDOL RUNWAY COLLECTION 2025',
        artists: ['日向坂46(けやき坂46)', '≠ME', '私立恵比寿中学', 'ばってん少女隊'],
      }),
      makeEvent({
        id: 'fest2',
        title: 'ちかっぱ祭2025',
        artists: ['AIBECK', '≠ME', '私立恵比寿中学', 'ばってん少女隊'],
      }),
    ];

    const result = aggregateArtists(events, ['≠ME'], events.length, 15);
    assert.equal(result.artistCounts.get('≠ME'), 4);
    assert.equal(result.artistCounts.get('私立恵比寿中学'), 2);
    assert.equal(result.artistCounts.get('ばってん少女隊'), 2);
    assert.equal(result.artistCounts.get('尾木波菜'), undefined);
  });

  it('resolves group name cleanly in attendance list even when title lacks group name', () => {
    const events: EventernoteEvent[] = [
      makeEvent({
        id: 'h1',
        date: '2025-05-01',
        month: 5,
        day: 1,
        title: '日向坂46 ARENA TOUR 2025',
        artists: ['日向坂46(けやき坂46)', ...hinataMembers],
      }),
      makeEvent({
        id: 'h2',
        date: '2025-06-15',
        month: 6,
        day: 15,
        title: '14thシングル『Love yourself!』リアルミート＆グリート',
        artists: ['日向坂46(けやき坂46)', ...hinataMembers],
      }),
    ];

    const { entries } = buildAttendanceList(
      events,
      { favoriteArtists: ['河田陽菜', '日向坂46(けやき坂46)'] },
      { deduplicateTitlePrefix: true }
    );

    assert.equal(entries[0].groupName, '日向坂46(けやき坂46)');
    assert.equal(entries[0].displayTitle, 'ARENA TOUR 2025');
    assert.equal(entries[1].groupName, '日向坂46(けやき坂46)');
  });
});
