import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventernoteEventsUrl,
  deduplicateEvents,
  extractEventernoteUserId,
  parseEventernoteEventsHtml,
  parseEventTimeInfo,
  parseValidYear,
} from './eventernoteParser';

test('buildEventernoteEventsUrl encodes userId cleanly', () => {
  assert.equal(
    buildEventernoteEventsUrl('sample_user', 2026),
    'https://www.eventernote.com/users/sample_user/events/?year=2026&limit=1000'
  );
});

test('deduplicateEvents removes duplicate entries with same id, date, and title', () => {
  const sample = {
    id: '503034',
    title: 'テストライブ',
    url: 'https://www.eventernote.com/events/503034',
    date: '2026-04-24',
    year: 2026,
    month: 4,
    day: 24,
    weekday: '土',
    venue: '横浜スタジアム',
    durationMinutes: 180,
    artists: ['アーティストA'],
    participantCount: 100,
  };
  assert.equal(deduplicateEvents([sample, { ...sample }]).length, 1);
  assert.equal(deduplicateEvents([sample, { ...sample, id: '503035' }]).length, 2);
});

test('extractEventernoteUserId handles raw IDs, @handles, and Eventernote URLs', () => {
  assert.equal(extractEventernoteUserId('sample_user'), 'sample_user');
  assert.equal(extractEventernoteUserId(' @sample_user '), 'sample_user');
  assert.equal(
    extractEventernoteUserId('https://www.eventernote.com/users/sample_user/events?year=2026'),
    'sample_user'
  );
  assert.equal(
    extractEventernoteUserId('eventernote.com/users/test-user_01/events'),
    'test-user_01'
  );
});

test('extractEventernoteUserId rejects invalid characters, traversal, and non-Eventernote URLs', () => {
  assert.equal(extractEventernoteUserId(''), null);
  assert.equal(extractEventernoteUserId('   '), null);
  assert.equal(extractEventernoteUserId('../admin'), null);
  assert.equal(extractEventernoteUserId('foo..bar'), null);
  assert.equal(extractEventernoteUserId('https://evil.example.com/users/sample_user/events'), null);
  assert.equal(extractEventernoteUserId('http://127.0.0.1/users/admin'), null);
  assert.equal(extractEventernoteUserId('user<script>'), null);
});

test('parseValidYear validates bounds properly', () => {
  assert.equal(parseValidYear(2026), 2026);
  assert.equal(parseValidYear('2025'), 2025);
  assert.equal(parseValidYear('1999'), null);
  assert.equal(parseValidYear('2099'), null);
  assert.equal(parseValidYear('abc'), null);
});

test('parseEventTimeInfo computes duration from start and end times', () => {
  const res = parseEventTimeInfo('開場 15:00 開演 17:00 終演 20:30');
  assert.equal(res.openTime, '15:00');
  assert.equal(res.startTime, '17:00');
  assert.equal(res.endTime, '20:30');
  assert.equal(res.durationMinutes, 210);

  const midnight = parseEventTimeInfo('開場 22:00 開演 23:00 終演 01:30');
  assert.equal(midnight.durationMinutes, 150);

  const missingEnd = parseEventTimeInfo('開場 16:00 開演 17:00');
  assert.equal(missingEnd.durationMinutes, null);
});

test('parseEventernoteEventsHtml parses profile, years, and event items accurately', () => {
  const sampleHtml = `
    <!doctype html>
    <html>
      <head><title>サンプルユーザー/sample_userの2026年参加イベント一覧 (2) Eventernote イベンターノート</title></head>
      <body>
        <h2 class="gb_subtitle">sample_userさんの参加イベント一覧(248件)</h2>
        <div class="gb_users_side_profile">
          <div class="thumb"><p><img src="https://eventernote.s3.ap-northeast-1.amazonaws.com/images/users/221766/icon_s.jpg" /></p></div>
          <div class="desc"><h2 class="name1">sample_user</h2><h3 class="name2">サンプルユーザー</h3></div>
        </div>
        <ul class="gb_actors_list">
          <li><a href="/actors/hinata/1">日向坂46</a></li>
          <li><a href="/actors/notme/2">≠ME</a></li>
        </ul>
        <div class="gb_calendar_score">
          <a href="/users/sample_user/events/?year=2026">2026</a>
          <a href="/users/sample_user/events/?year=2026&month=4">2</a>
          <a href="/users/sample_user/events/?year=2025">2025</a>
          <a href="/users/sample_user/events/?year=2025&month=11">5</a>
        </div>
        <div class="gb_event_list">
          <ul>
            <li class="clearfix">
              <div class="date">
                <p class="day6">2026-04-24 (<span class="wday6">土</span>)</p>
                <p><img src="https://eventernote.s3.amazonaws.com/images/events/503034_s.jpg" /></p>
              </div>
              <div class="event">
                <h4><a href="/events/503034">行くぜ！超ときめき♡宣伝部 at 横浜スタジアム</a></h4>
                <div class="place">会場: <a href="/places/18">横浜スタジアム</a></div>
                <div class="place"><span class="s">開場 15:00 開演 17:00 終演 20:00</span></div>
                <div class="actor">
                  <ul>
                    <li>出演者:</li>
                    <li><a href="/actors/a/1">超ときめき♡宣伝部</a></li>
                    <li><a href="/actors/b/2">菅田愛貴</a></li>
                  </ul>
                </div>
              </div>
              <div class="note_count"><p>160</p></div>
            </li>
          </ul>
        </div>
      </body>
    </html>
  `;

  const parsed = parseEventernoteEventsHtml(sampleHtml, 'sample_user');
  assert.equal(parsed.profile.userId, 'sample_user');
  assert.equal(parsed.profile.displayName, 'サンプルユーザー');
  assert.equal(parsed.profile.totalAllTimeEvents, 248);
  assert.deepEqual(parsed.profile.availableYears, [2026, 2025]);
  assert.deepEqual(parsed.profile.favoriteArtists, ['日向坂46', '≠ME']);
  assert.deepEqual(parsed.monthlyEventCounts, { 2026: { 4: 2 }, 2025: { 11: 5 } });
  assert.equal(parsed.events.length, 1);
  assert.equal(parsed.events[0].id, '503034');
  assert.equal(parsed.events[0].venue, '横浜スタジアム');
  assert.equal(parsed.events[0].durationMinutes, 180);
  assert.equal(parsed.events[0].weekday, '土');
  assert.equal(parsed.events[0].participantCount, 160);
  assert.deepEqual(parsed.events[0].artists, ['超ときめき♡宣伝部', '菅田愛貴']);
});
