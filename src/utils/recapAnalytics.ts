import type {
  EventernoteEvent,
  EventernoteUserProfile,
  MonthlyMetric,
  PersonaProfile,
  RankedItem,
  RecapAnalytics,
  WeekdayMetric,
} from '../types/recap';
import { aggregateArtists } from './artistAggregation';

const WEEKDAYS_ORDER = ['月', '火', '水', '木', '金', '土', '日'];
const DEFAULT_FALLBACK_EVENT_MINUTES = 150; // 2.5h estimate when end time is not listed on Eventernote

function sortEventsChronologically(events: EventernoteEvent[]): EventernoteEvent[] {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeA = a.startTime ?? a.openTime ?? '99:99';
    const timeB = b.startTime ?? b.openTime ?? '99:99';
    return timeA.localeCompare(timeB);
  });
}

function buildRanking(counts: Map<string, number>, totalEvents: number, limit = 15): RankedItem[] {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .slice(0, limit)
    .map(([name, count]) => ({
      name,
      count,
      percentage: totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0,
    }));
}

function computeLongestMonthStreak(monthlyCounts: MonthlyMetric[]): number {
  let longest = 0;
  let current = 0;
  for (const m of monthlyCounts) {
    if (m.count > 0) {
      current += 1;
      if (current > longest) longest = current;
    } else {
      current = 0;
    }
  }
  return longest;
}

function classifyPersona(params: {
  totalEvents: number;
  weekendRatioPct: number;
  topArtist: RankedItem | null;
  topVenue: RankedItem | null;
  uniqueVenuesCount: number;
  uniqueArtistsCount: number;
  multiEventDaysCount: number;
  activeMonthsCount: number;
}): PersonaProfile {
  const {
    totalEvents,
    weekendRatioPct,
    topArtist,
    topVenue,
    uniqueVenuesCount,
    uniqueArtistsCount,
    multiEventDaysCount,
    activeMonthsCount,
  } = params;

  if (totalEvents === 0) {
    return {
      id: 'quiet-year',
      title: '充電と準備のオフシーズン',
      englishTag: 'REST & RECHARGE',
      summary: 'この年の参加登録イベントはありませんでした。次の現場に向けた静かな1年です。',
      reasons: ['参加登録数 0回'],
    };
  }

  const topArtistShare = topArtist ? topArtist.percentage : 0;
  const topVenueShare = topVenue ? topVenue.percentage : 0;

  // 1. High frequency multi-event specialist
  if (multiEventDaysCount >= 8 || (totalEvents >= 20 && multiEventDaysCount / totalEvents >= 0.18)) {
    return {
      id: 'double-header-pro',
      title: '限界突破の現場回しマスター',
      englishTag: 'MULTI-STAGE RUNNER',
      summary: '昼夜公演や同日複数現場を華麗にハシゴする、体力と情熱を兼ね備えた精鋭イベンター。',
      reasons: [
        `同日複数イベント参戦が年間 ${multiEventDaysCount}日`,
        `年間合計 ${totalEvents}回の高密度スケジュール`,
        `全${activeMonthsCount}ヶ月にわたり現場へ足を運んだ継続力`,
      ],
    };
  }

  // 2. Super high event count all-year grinder
  if (totalEvents >= 60 && activeMonthsCount >= 10) {
    return {
      id: 'iron-eventer',
      title: '年間を通して駆け抜けた鉄人イベンター',
      englishTag: 'ALL-SEASON HEADLINER',
      summary: '季節を問わずライブハウスからアリーナまで足を運び続けた、圧倒的な行動力の持ち主。',
      reasons: [
        `年間 ${totalEvents}回参戦（平均 ${(365 / totalEvents).toFixed(1)}日に1回ペース）`,
        `${activeMonthsCount}ヶ月連続クラスで途切れない参戦リズム`,
        `${uniqueVenuesCount}ヶ所の会場を巡ったフットワーク`,
      ],
    };
  }

  // 3. Dedicated single-oshi supporter
  if (topArtist && topArtistShare >= 55 && totalEvents >= 5) {
    return {
      id: 'devoted-supporter',
      title: '推しに真っ直ぐな一途の守護神',
      englishTag: 'TRUE DEVOTEE',
      summary: `${topArtist.name}の現場を中心に、ブレない愛で1年間の思い出を積み上げたスタイル。`,
      reasons: [
        `最多出演「${topArtist.name}」が全参戦の ${topArtistShare}%（${topArtist.count}回）`,
        `年間 ${totalEvents}回の現場で濃密な応援を記録`,
        topVenue ? `ホーム会場は「${topVenue.name}」（${topVenue.count}回）` : `全${uniqueVenuesCount}会場に参戦`,
      ],
    };
  }

  // 4. Venue explorer
  if (uniqueVenuesCount >= 15 && uniqueVenuesCount / totalEvents >= 0.45) {
    return {
      id: 'venue-explorer',
      title: '各地のステージを巡る現場エクスプローラー',
      englishTag: 'STAGE EXPLORER',
      summary: 'さまざまな会場の空気と音響を味わい尽くす、好奇心旺盛なライブ旅人タイプ。',
      reasons: [
        `年間で ${uniqueVenuesCount}ヶ所の異なる会場を訪問`,
        `出会った出演者はのべ ${uniqueArtistsCount}組`,
        `年間 ${totalEvents}回のステージで多彩な景色を体感`,
      ],
    };
  }

  // 5. Weekend warrior
  if (weekendRatioPct >= 75 && totalEvents >= 4) {
    return {
      id: 'weekend-warrior',
      title: '週末全力参戦のライブハンター',
      englishTag: 'WEEKEND HEADLINER',
      summary: '平日を乗り越えたご褒美に、土日の現場でエネルギーを全解放する王道スタイル。',
      reasons: [
        `土日参戦率が ${weekendRatioPct}%`,
        `年間 ${totalEvents}回の現場を週末中心に満喫`,
        topArtist ? `最も多く会ったのは「${topArtist.name}」（${topArtist.count}回）` : `全${uniqueVenuesCount}会場を訪問`,
      ],
    };
  }

  // 6. Home venue resident
  if (topVenue && topVenueShare >= 35 && totalEvents >= 5) {
    return {
      id: 'home-resident',
      title: 'ホーム会場を愛する常連イベンター',
      englishTag: 'HOME STAGE REGULAR',
      summary: `${topVenue.name}を拠点に、馴染みの空間で最高の瞬間を重ねた1年。`,
      reasons: [
        `「${topVenue.name}」への訪問が ${topVenue.count}回（${topVenueShare}%）`,
        `年間 ${totalEvents}回のイベントに参加`,
        `${activeMonthsCount}ヶ月間にわたりバランス良く参戦`,
      ],
    };
  }

  // 7. Balanced all-rounder
  return {
    id: 'balanced-curator',
    title: '感性で選び抜くオールラウンド参戦家',
    englishTag: 'LIVE CURATOR',
    summary: 'アーティストも会場もバランス良く楽しみ、1回1回の公演を大切に味わうスマートな現場スタイル。',
    reasons: [
      `年間 ${totalEvents}回参戦・${uniqueVenuesCount}会場を訪問`,
      `のべ ${uniqueArtistsCount}組のアーティスト・出演者と共演空間を共有`,
      `土日比率 ${weekendRatioPct}% のバランスの取れたペース`,
    ],
  };
}

/**
 * Pure analytics computation from a year's Eventernote events and user profile.
 */
export function computeRecapAnalytics(
  rawEvents: EventernoteEvent[],
  year: number,
  profile: EventernoteUserProfile
): RecapAnalytics {
  const yearEvents = sortEventsChronologically(rawEvents.filter((e) => e.year === year));
  const totalEvents = yearEvents.length;

  const shareOfAllTimePct =
    profile.totalAllTimeEvents > 0
      ? Math.min(100, Math.round((totalEvents / profile.totalAllTimeEvents) * 100))
      : totalEvents > 0
        ? 100
        : 0;

  // Estimated total hours at events
  let totalMinutes = 0;
  let measuredHoursEventCount = 0;
  for (const ev of yearEvents) {
    if (ev.durationMinutes !== null && ev.durationMinutes > 0) {
      totalMinutes += ev.durationMinutes;
      measuredHoursEventCount += 1;
    } else {
      totalMinutes += DEFAULT_FALLBACK_EVENT_MINUTES;
    }
  }
  const estimatedTotalHours = Math.round(totalMinutes / 60);

  const averageIntervalDays =
    totalEvents > 0 ? Math.round((365 / totalEvents) * 10) / 10 : null;

  // Monthly distribution
  const monthBuckets = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: `${idx + 1}月`,
    count: 0,
  }));
  for (const ev of yearEvents) {
    if (ev.month >= 1 && ev.month <= 12) {
      monthBuckets[ev.month - 1].count += 1;
    }
  }
  const activeMonthsCount = monthBuckets.filter((m) => m.count > 0).length;
  const longestMonthStreak = computeLongestMonthStreak(monthBuckets);
  const peakMonth =
    totalEvents > 0
      ? monthBuckets.reduce((best, cur) => (cur.count > best.count ? cur : best), monthBuckets[0])
      : null;

  // Artists (group-event consolidated & favorite-prioritized) & Venues counts
  const artistAgg = aggregateArtists(yearEvents, profile.favoriteArtists, totalEvents, 15);
  const venueCounts = new Map<string, number>();
  const weekdayCounts = new Map<string, number>(WEEKDAYS_ORDER.map((w) => [w, 0]));
  const eventsByDate = new Map<string, EventernoteEvent[]>();

  let daytimeEventsCount = 0;
  let nighttimeEventsCount = 0;

  for (const ev of yearEvents) {
    if (ev.venue && ev.venue !== '会場未設定') {
      venueCounts.set(ev.venue, (venueCounts.get(ev.venue) ?? 0) + 1);
    }
    if (weekdayCounts.has(ev.weekday)) {
      weekdayCounts.set(ev.weekday, (weekdayCounts.get(ev.weekday) ?? 0) + 1);
    }

    const dayList = eventsByDate.get(ev.date) ?? [];
    dayList.push(ev);
    eventsByDate.set(ev.date, dayList);

    const startRef = ev.startTime ?? ev.openTime;
    if (startRef) {
      const hour = Number.parseInt(startRef.split(':')[0], 10);
      if (!Number.isNaN(hour)) {
        if (hour < 16) daytimeEventsCount += 1;
        else nighttimeEventsCount += 1;
      }
    }
  }

  const topArtists = artistAgg.topArtists;
  const topVenues = buildRanking(venueCounts, totalEvents, 15);

  const weekdayDistribution: WeekdayMetric[] = WEEKDAYS_ORDER.map((weekday) => ({
    weekday,
    count: weekdayCounts.get(weekday) ?? 0,
    isWeekend: weekday === '土' || weekday === '日',
  }));

  const weekendEventsCount = weekdayDistribution
    .filter((d) => d.isWeekend)
    .reduce((sum, d) => sum + d.count, 0);
  const weekdayEventsCount = totalEvents - weekendEventsCount;
  const weekendRatioPct = totalEvents > 0 ? Math.round((weekendEventsCount / totalEvents) * 100) : 0;
  const peakWeekday =
    totalEvents > 0
      ? weekdayDistribution.reduce((best, cur) => (cur.count > best.count ? cur : best), weekdayDistribution[0])
      : null;

  // Multi-event days & busiest day
  let multiEventDaysCount = 0;
  let busiestDay: RecapAnalytics['busiestDay'] = null;
  for (const [date, dayEvents] of eventsByDate.entries()) {
    if (dayEvents.length >= 2) {
      multiEventDaysCount += 1;
    }
    if (!busiestDay || dayEvents.length > busiestDay.count) {
      busiestDay = {
        date,
        weekday: dayEvents[0].weekday,
        count: dayEvents.length,
        titles: dayEvents.map((e) => e.title),
      };
    }
  }

  const firstEvent = yearEvents[0] ?? null;
  const lastEvent = yearEvents[yearEvents.length - 1] ?? null;

  const eventsWithParticipants = yearEvents.filter((e) => e.participantCount > 0);
  const biggestEvent =
    eventsWithParticipants.length > 0
      ? eventsWithParticipants.reduce((best, cur) =>
          cur.participantCount > best.participantCount ? cur : best
        )
      : null;
  const mostIntimateEvent =
    eventsWithParticipants.length > 0
      ? eventsWithParticipants.reduce((best, cur) =>
          cur.participantCount < best.participantCount ? cur : best
        )
      : null;

  const persona = classifyPersona({
    totalEvents,
    weekendRatioPct,
    topArtist: topArtists[0] ?? null,
    topVenue: topVenues[0] ?? null,
    uniqueVenuesCount: venueCounts.size,
    uniqueArtistsCount: artistAgg.uniqueArtistsCount,
    multiEventDaysCount,
    activeMonthsCount,
  });

  return {
    year,
    totalEvents,
    shareOfAllTimePct,
    estimatedTotalHours,
    measuredHoursEventCount,
    averageIntervalDays,
    activeMonthsCount,
    longestMonthStreak,
    monthlyCounts: monthBuckets,
    peakMonth,
    topArtists,
    topArtistsByCount: artistAgg.topArtistsByCount,
    hasFavoriteArtistPriority: artistAgg.hasFavoriteArtistPriority,
    uniqueArtistsCount: artistAgg.uniqueArtistsCount,
    topVenues,
    uniqueVenuesCount: venueCounts.size,
    weekdayDistribution,
    weekendEventsCount,
    weekdayEventsCount,
    weekendRatioPct,
    peakWeekday,
    daytimeEventsCount,
    nighttimeEventsCount,
    multiEventDaysCount,
    busiestDay,
    firstEvent,
    lastEvent,
    biggestEvent,
    mostIntimateEvent,
    persona,
  };
}
