import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRecapAnalytics } from './recapAnalytics';
import { buildDemoRecapResponse } from '../data/demoRecapData';
import type { EventernoteEvent, EventernoteUserProfile } from '../types/recap';

const mockProfile: EventernoteUserProfile = {
  userId: 'tester',
  displayName: 'テストユーザー',
  totalAllTimeEvents: 20,
  favoriteArtists: ['推しグループ'],
  availableYears: [2026],
};

test('computeRecapAnalytics handles empty event lists safely', () => {
  const result = computeRecapAnalytics([], 2026, mockProfile);
  assert.equal(result.totalEvents, 0);
  assert.equal(result.estimatedTotalHours, 0);
  assert.equal(result.peakMonth, null);
  assert.equal(result.firstEvent, null);
  assert.equal(result.persona.id, 'quiet-year');
});

test('computeRecapAnalytics calculates monthly counts, multi-event days, and rankings accurately', () => {
  const events: EventernoteEvent[] = [
    {
      id: '1',
      title: 'ライブ昼公演',
      url: 'https://www.eventernote.com/events/1',
      date: '2026-03-14',
      year: 2026,
      month: 3,
      day: 14,
      weekday: '土',
      venue: 'Kアリーナ横浜',
      startTime: '13:00',
      endTime: '15:00',
      durationMinutes: 120,
      artists: ['推しグループ', 'メンバーA'],
      participantCount: 500,
    },
    {
      id: '2',
      title: 'ライブ夜公演',
      url: 'https://www.eventernote.com/events/2',
      date: '2026-03-14',
      year: 2026,
      month: 3,
      day: 14,
      weekday: '土',
      venue: 'Kアリーナ横浜',
      startTime: '18:00',
      endTime: '20:30',
      durationMinutes: 150,
      artists: ['推しグループ', 'メンバーA'],
      participantCount: 800,
    },
    {
      id: '3',
      title: '春のフェス',
      url: 'https://www.eventernote.com/events/3',
      date: '2026-04-05',
      year: 2026,
      month: 4,
      day: 5,
      weekday: '日',
      venue: '横浜スタジアム',
      startTime: '17:00',
      endTime: '20:00',
      durationMinutes: 180,
      artists: ['推しグループ', '別グループ'],
      participantCount: 1200,
    },
    // Different year should be ignored
    {
      id: '4',
      title: '前年のイベント',
      url: 'https://www.eventernote.com/events/4',
      date: '2025-12-20',
      year: 2025,
      month: 12,
      day: 20,
      weekday: '土',
      venue: '東京ドーム',
      durationMinutes: 180,
      artists: ['別グループ'],
      participantCount: 2000,
    },
  ];

  const stats = computeRecapAnalytics(events, 2026, mockProfile);
  assert.equal(stats.totalEvents, 3);
  assert.equal(stats.shareOfAllTimePct, 15);
  assert.equal(stats.estimatedTotalHours, 8); // (120 + 150 + 180) = 450min = 7.5h -> 8h
  assert.equal(stats.peakMonth?.month, 3);
  assert.equal(stats.peakMonth?.count, 2);
  assert.equal(stats.activeMonthsCount, 2);
  assert.equal(stats.longestMonthStreak, 2);
  assert.equal(stats.multiEventDaysCount, 1);
  assert.equal(stats.busiestDay?.date, '2026-03-14');
  assert.equal(stats.busiestDay?.count, 2);
  assert.equal(stats.topArtists[0].name, '推しグループ');
  assert.equal(stats.topArtists[0].count, 3);
  assert.equal(stats.topVenues[0].name, 'Kアリーナ横浜');
  assert.equal(stats.topVenues[0].count, 2);
  assert.equal(stats.weekendRatioPct, 100);
  assert.equal(stats.daytimeEventsCount, 1);
  assert.equal(stats.nighttimeEventsCount, 2);
  assert.equal(stats.firstEvent?.id, '1');
  assert.equal(stats.lastEvent?.id, '3');
  assert.equal(stats.biggestEvent?.id, '3');
});

test('buildDemoRecapResponse produces complete deterministic analytics', () => {
  const demo = buildDemoRecapResponse(2026);
  assert.equal(demo.year, 2026);
  assert.equal(demo.isDemo, true);
  assert.ok(demo.analytics.totalEvents >= 20);
  assert.ok(demo.analytics.topArtists.length >= 5);
  assert.ok(demo.analytics.topVenues.length >= 5);
  assert.equal(demo.analytics.monthlyCounts.length, 12);
});
