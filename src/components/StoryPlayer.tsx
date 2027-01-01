import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type { RecapResponse, RecapStyle } from '../types/recap';
import { RECAP_THEMES } from '../utils/recapThemes';
import type { PosterFormat } from '../utils/posterCanvas';
import {
  advanceAutoSlide,
  createInitialPlaybackState,
  getRemainingMs,
  getSegmentVisualState,
  goToSlide,
  resetPlayback,
  syncSeekForMount,
  togglePlayback,
} from '../utils/storyPlayback';

interface StoryPlayerProps {
  recap: RecapResponse;
  style: RecapStyle;
  onExportPng: (format: PosterFormat) => void;
  onCopyShareText: () => void;
  copiedShare: boolean;
  isExporting: boolean;
}

const SLIDE_META = [
  { id: 'cover', title: 'オープニング', short: 'Cover' },
  { id: 'impact', title: '年間参戦インパクト', short: 'Total' },
  { id: 'monthly', title: '月別参戦リズム', short: 'Monthly' },
  { id: 'artists', title: '最多アーティスト TOP 5', short: 'Artists' },
  { id: 'venues', title: 'ホーム会場 & 巡礼', short: 'Venues' },
  { id: 'dna', title: '曜日・時間帯 & はじめ/納め', short: 'Schedule' },
  { id: 'persona', title: 'あなたの現場タイプ', short: 'Persona' },
  { id: 'summary', title: '年間まとめポスター', short: 'Poster' },
];

const AUTO_ADVANCE_MS = 6500;

export function StoryPlayer({
  recap,
  style,
  onExportPng,
  onCopyShareText,
  copiedShare,
  isExporting,
}: StoryPlayerProps) {
  const [playback, setPlayback] = useState(createInitialPlaybackState);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const { slideIndex, isPlaying } = playback;
  const theme = RECAP_THEMES[style];
  const { profile, year, analytics } = recap;
  const totalSlides = SLIDE_META.length;

  const setFullscreenSynced = (next: boolean | ((prev: boolean) => boolean)) => {
    setPlayback((prev) => syncSeekForMount(prev, Date.now(), AUTO_ADVANCE_MS));
    setIsFullscreen(next);
  };

  const handleTogglePlay = () => {
    setPlayback((prev) => togglePlayback(prev, totalSlides, Date.now(), AUTO_ADVANCE_MS));
  };

  const handleSelectSlide = (idx: number, stopPlayback = false) => {
    setPlayback((prev) => goToSlide(prev, idx, totalSlides, Date.now(), { stopPlayback }));
  };

  const handleReset = () => {
    setPlayback((prev) => resetPlayback(prev));
  };

  const goPrev = () => {
    setPlayback((prev) => goToSlide(prev, prev.slideIndex - 1, totalSlides, Date.now()));
  };

  const goNext = () => {
    setPlayback((prev) => goToSlide(prev, prev.slideIndex + 1, totalSlides, Date.now()));
  };

  useEffect(() => {
    setPlayback(createInitialPlaybackState());
    setIsFullscreen(false);
  }, [recap.profile.userId, recap.year]);

  useEffect(() => {
    setBgFailed(false);
  }, [style]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!playback.isPlaying) return;
    const remainingMs = getRemainingMs(playback, Date.now(), AUTO_ADVANCE_MS);
    const timer = window.setTimeout(() => {
      setPlayback((prev) => advanceAutoSlide(prev, totalSlides, Date.now()));
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [
    playback.isPlaying,
    playback.slideIndex,
    playback.epoch,
    playback.runStartedAt,
    playback.elapsedMs,
    totalSlides,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') {
        setPlayback((prev) => goToSlide(prev, prev.slideIndex + 1, totalSlides, Date.now()));
      } else if (e.key === 'ArrowLeft') {
        setPlayback((prev) => goToSlide(prev, prev.slideIndex - 1, totalSlides, Date.now()));
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlayback((prev) => togglePlayback(prev, totalSlides, Date.now(), AUTO_ADVANCE_MS));
      } else if (e.key === 'Escape' && isFullscreen) {
        e.preventDefault();
        setPlayback((prev) => syncSeekForMount(prev, Date.now(), AUTO_ADVANCE_MS));
        setIsFullscreen(false);
      } else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPlayback((prev) => syncSeekForMount(prev, Date.now(), AUTO_ADVANCE_MS));
        setIsFullscreen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [totalSlides, isFullscreen]);

  const maxMonthCount = Math.max(1, ...analytics.monthlyCounts.map((m) => m.count));
  const maxWeekdayCount = Math.max(1, ...analytics.weekdayDistribution.map((d) => d.count));

  const gradientClass = theme.slideGradients[slideIndex] ?? theme.slideGradients[0];

  const renderSlideGraphicDecoration = () => {
    if (style === 'wrapped') {
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full opacity-20 blur-2xl"
          style={{ backgroundColor: slideIndex % 2 === 0 ? theme.accentHex : theme.secondaryHex }}
        />
      );
    }
    if (style === 'replay') {
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background: `radial-gradient(circle at 80% 18%, ${theme.accentHex}55, transparent 50%), radial-gradient(circle at 18% 85%, ${theme.secondaryHex}30, transparent 55%)`,
          }}
        />
      );
    }
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 flex h-24 items-start justify-between gap-1 px-6 opacity-20"
      >
        {[40, 75, 55, 95, 35, 80, 60, 45, 90, 50, 70, 35].map((h, i) => (
          <div
            key={i}
            className="w-2 rounded-b-sm"
            style={{
              height: `${h}%`,
              backgroundColor: i % 3 === 0 ? theme.accentHex : theme.secondaryHex,
            }}
          />
        ))}
      </div>
    );
  };

  const renderSlideBody = () => {
    switch (slideIndex) {
      case 0:
        return (
          <div key={`slide-0-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div className="mt-4">
              <p
                className="font-mono text-xs font-bold tracking-widest"
                style={{ color: theme.accentHex }}
              >
                {style === 'wrapped'
                  ? 'EVENTER WRAPPED'
                  : style === 'replay'
                    ? 'EVENT REPLAY'
                    : 'LIVE MUSIC RECAP'}
              </p>
              <h2 className="font-display mt-3 text-6xl font-black tracking-tight text-white tabular-nums">
                {year}
              </h2>
              <p className="font-display mt-1 text-2xl font-bold text-zinc-100">
                あなたの現場ストーリー
              </p>
            </div>

            <div className="space-y-4">
              <div className="border-t border-white/20 pt-4">
                <p className="text-xs text-zinc-300">EVENTER PROFILE</p>
                <p className="font-display mt-1 text-2xl font-extrabold text-white truncate">
                  {profile.displayName}
                </p>
                <p className="font-mono text-xs text-zinc-300">
                  @{profile.userId} · 全期間 {profile.totalAllTimeEvents}件の記録
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                className={`pointer-events-auto relative z-30 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all ${theme.buttonClass}`}
              >
                <span>振り返りをはじめる</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        );

      case 1:
        return (
          <div key={`slide-1-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">{year}年の参戦スケール</p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-white">
                あなたが足を運んだ現場は…
              </h2>
            </div>

            <div className="my-auto">
              <div className="flex items-baseline gap-2">
                <span
                  className="font-display text-8xl font-black tracking-tight tabular-nums leading-none"
                  style={{ color: theme.accentHex }}
                >
                  {analytics.totalEvents}
                </span>
                <span className="font-display text-2xl font-bold text-white">回</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-zinc-200">
                {analytics.averageIntervalDays
                  ? `平均 ${analytics.averageIntervalDays}日に1回 のペースで会場へ向かいました。`
                  : 'この年の参加登録はありませんでした。'}
              </p>

              <div className="mt-7 grid grid-cols-2 gap-4 border-t border-white/15 pt-5">
                <div>
                  <p className="text-xs text-zinc-400">推定ライブ滞在時間</p>
                  <p className="font-display mt-1 text-3xl font-extrabold text-white tabular-nums">
                    {analytics.estimatedTotalHours}
                    <span className="ml-1 text-sm font-semibold text-zinc-300">時間</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">全期間に占める割合</p>
                  <p className="font-display mt-1 text-3xl font-extrabold text-white tabular-nums">
                    {analytics.shareOfAllTimePct}
                    <span className="ml-1 text-sm font-semibold text-zinc-300">%</span>
                  </p>
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-400">
              ※ 開演〜終演時刻が記載された {analytics.measuredHoursEventCount}件の実測値をもとに算出
            </p>
          </div>
        );

      case 2:
        return (
          <div key={`slide-2-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">月別参戦リズム</p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-white">
                {analytics.peakMonth
                  ? `いちばん熱かったのは ${analytics.peakMonth.label}`
                  : '1年間の月別推移'}
              </h2>
              {analytics.peakMonth && (
                <p className="mt-1 text-sm text-zinc-300">
                  ひと月だけで{' '}
                  <span
                    className="font-display font-bold tabular-nums"
                    style={{ color: theme.accentHex }}
                  >
                    {analytics.peakMonth.count}回
                  </span>{' '}
                  のイベントに参加しました。
                </p>
              )}
            </div>

            {/* 12-Month Chart */}
            <div className="my-auto py-4">
              <div className="flex h-44 items-end gap-1.5">
                {analytics.monthlyCounts.map((m, idx) => {
                  const pct = m.count > 0 ? Math.max(12, Math.round((m.count / maxMonthCount) * 100)) : 5;
                  const isPeak = analytics.peakMonth?.month === m.month && m.count > 0;
                  return (
                    <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                      <span className="font-mono text-[10px] font-semibold text-zinc-300 tabular-nums">
                        {m.count > 0 ? m.count : ''}
                      </span>
                      <div
                        className="animate-bar-grow w-full rounded-t-md"
                        style={{
                          height: `${pct}%`,
                          animationDelay: `${idx * 30}ms`,
                          backgroundColor: isPeak
                            ? theme.accentHex
                            : m.count > 0
                              ? 'rgba(255,255,255,0.45)'
                              : 'rgba(255,255,255,0.12)',
                        }}
                      />
                      <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                        {m.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-xs">
              <div>
                <p className="text-zinc-400">最長連続参戦</p>
                <p className="font-display mt-0.5 text-xl font-bold text-white tabular-nums">
                  {analytics.longestMonthStreak}ヶ月連続
                </p>
              </div>
              <div>
                <p className="text-zinc-400">同日複数参戦（回し）</p>
                <p className="font-display mt-0.5 text-xl font-bold text-white tabular-nums">
                  {analytics.multiEventDaysCount}日
                </p>
              </div>
            </div>
          </div>
        );

      case 3: {
        const topFive = analytics.topArtists.slice(0, 5);
        const topCount = Math.max(1, ...topFive.map((a) => a.count));
        return (
          <div key={`slide-3-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">
                {analytics.hasFavoriteArtistPriority
                  ? 'お気に入り登録を優先・グループ公演を集約'
                  : `全 ${analytics.uniqueArtistsCount}組の中でいちばん会った出演者`}
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-white">
                Top Artists {year}
              </h2>
            </div>

            <div className="my-auto space-y-3.5 py-2">
              {topFive.length > 0 ? (
                topFive.map((artist, idx) => {
                  const widthPct = Math.max(16, Math.round((artist.count / topCount) * 100));
                  return (
                    <div key={artist.name} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span
                            className="font-mono text-sm font-bold tabular-nums shrink-0"
                            style={{ color: idx === 0 ? theme.accentHex : '#a1a1aa' }}
                          >
                            0{idx + 1}
                          </span>
                          <span
                            className={`truncate ${
                              idx === 0
                                ? 'font-display text-lg font-extrabold text-white'
                                : 'text-sm font-semibold text-zinc-100'
                            }`}
                          >
                            {artist.name}
                          </span>
                          {artist.isFavorite && (
                            <span
                              className="shrink-0 text-[10px] font-bold"
                              style={{ color: theme.accentHex }}
                              title="マイページのお気に入り登録"
                              aria-label="お気に入り"
                            >
                              ★
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs font-bold text-zinc-200 tabular-nums shrink-0">
                          {artist.count}回
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor:
                              idx === 0
                                ? theme.accentHex
                                : idx === 1
                                  ? theme.secondaryHex
                                  : 'rgba(255,255,255,0.45)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-zinc-400">出演者タグが登録されたイベントはありませんでした。</p>
              )}
            </div>

            {topFive[0] && (
              <p className="border-t border-white/15 pt-4 text-xs text-zinc-300">
                1位の「{topFive[0].name}」は、全参戦イベントの{' '}
                <span className="font-mono font-bold text-white">{topFive[0].percentage}%</span> に出演しています。
              </p>
            )}
          </div>
        );
      }

      case 4: {
        const homeVenue = analytics.topVenues[0];
        const otherVenues = analytics.topVenues.slice(1, 5);
        return (
          <div key={`slide-4-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">
                年間 {analytics.uniqueVenuesCount}ヶ所の会場を訪問
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-white">
                あなたのホーム会場
              </h2>
            </div>

            <div className="my-auto">
              {homeVenue ? (
                <>
                  <p
                    className="font-mono text-xs font-bold tracking-wider"
                    style={{ color: theme.accentHex }}
                  >
                    #1 MOST VISITED VENUE
                  </p>
                  <p className="font-display mt-2 text-3xl font-black leading-tight text-white">
                    {homeVenue.name}
                  </p>
                  <p className="mt-2 font-mono text-sm text-zinc-200 tabular-nums">
                    年間 {homeVenue.count}回訪問 · 全参戦の {homeVenue.percentage}%
                  </p>

                  {otherVenues.length > 0 && (
                    <div className="mt-6 space-y-2.5 border-t border-white/15 pt-4">
                      {otherVenues.map((venue, idx) => (
                        <div
                          key={venue.name}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="flex items-baseline gap-2.5 min-w-0">
                            <span className="font-mono text-xs text-zinc-400 tabular-nums">
                              0{idx + 2}
                            </span>
                            <span className="truncate text-zinc-100">{venue.name}</span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-zinc-300 tabular-nums shrink-0">
                            {venue.count}回
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-zinc-400">会場データがありませんでした。</p>
              )}
            </div>

            <p className="text-xs text-zinc-400">
              訪れた会場数: {analytics.uniqueVenuesCount} 会場
            </p>
          </div>
        );
      }

      case 5:
        return (
          <div key={`slide-5-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">参戦スケジュール DNA</p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-white">
                {analytics.peakWeekday
                  ? `${analytics.peakWeekday.weekday}曜日がもっともアクティブ`
                  : '曜日と時間帯の傾向'}
              </h2>
              <p className="mt-1 text-xs text-zinc-300 tabular-nums">
                土日参戦率 {analytics.weekendRatioPct}% · 昼公演 {analytics.daytimeEventsCount}回 / 夜公演{' '}
                {analytics.nighttimeEventsCount}回
              </p>
            </div>

            {/* Weekday bars */}
            <div className="my-auto space-y-5">
              <div className="flex h-28 items-end gap-2">
                {analytics.weekdayDistribution.map((w) => {
                  const pct =
                    w.count > 0 ? Math.max(15, Math.round((w.count / maxWeekdayCount) * 100)) : 6;
                  const isTop = analytics.peakWeekday?.weekday === w.weekday && w.count > 0;
                  return (
                    <div key={w.weekday} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
                      <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
                        {w.count}
                      </span>
                      <div
                        className="w-full rounded-t-md"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: isTop
                            ? theme.accentHex
                            : w.isWeekend
                              ? `${theme.secondaryHex}99`
                              : 'rgba(255,255,255,0.28)',
                        }}
                      />
                      <span className="text-xs font-semibold text-zinc-300">{w.weekday}</span>
                    </div>
                  );
                })}
              </div>

              {/* First & Last event of the year */}
              <div className="space-y-3 border-t border-white/15 pt-4 text-xs">
                {analytics.firstEvent && (
                  <div>
                    <p className="font-mono text-zinc-400">
                      参戦はじめ · {analytics.firstEvent.date} ({analytics.firstEvent.weekday})
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-white">
                      {analytics.firstEvent.title}
                    </p>
                  </div>
                )}
                {analytics.lastEvent && (
                  <div>
                    <p className="font-mono text-zinc-400">
                      参戦納め · {analytics.lastEvent.date} ({analytics.lastEvent.weekday})
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-white">
                      {analytics.lastEvent.title}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {analytics.busiestDay && analytics.busiestDay.count >= 2 ? (
              <p className="text-xs text-zinc-300">
                年間最多回しデー: {analytics.busiestDay.date}（{analytics.busiestDay.count}現場）
              </p>
            ) : (
              <p className="text-xs text-zinc-400">1公演ずつじっくり味わうスタイル</p>
            )}
          </div>
        );

      case 6:
        return (
          <div key={`slide-6-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-300">データから導き出された</p>
              <p
                className="font-mono mt-2 text-xs font-bold tracking-widest"
                style={{ color: theme.accentHex }}
              >
                {analytics.persona.englishTag}
              </p>
              <h2
                className="font-display mt-2 text-3xl font-black leading-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                {analytics.persona.title}
              </h2>
            </div>

            <div className="my-auto space-y-5">
              <p className="text-sm leading-relaxed text-zinc-200">{analytics.persona.summary}</p>
              <ul className="space-y-2.5 border-t border-white/15 pt-4 text-sm text-zinc-100">
                {analytics.persona.reasons.map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      className="font-mono text-xs font-bold mt-0.5 shrink-0"
                      style={{ color: theme.accentHex }}
                    >
                      0{idx + 1}.
                    </span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-zinc-400">
              あなたの{year}年の実績データから自動判定されました
            </p>
          </div>
        );

      case 7:
      default:
        return (
          <div key={`slide-7-${style}`} className="animate-slide-reveal flex flex-1 flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold" style={{ color: theme.accentHex }}>
                  EVENTRECAP {year}
                </span>
                <span className="text-zinc-300">@{profile.userId}</span>
              </div>
              <h2 className="font-display mt-2 text-2xl font-black text-white truncate">
                {profile.displayName}
              </h2>
            </div>

            {/* Compact Poster Summary */}
            <div className="my-auto space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/15 bg-black/35 p-3.5 text-center">
                <div>
                  <p className="text-[11px] text-zinc-400">参戦数</p>
                  <p
                    className="font-display mt-0.5 text-2xl font-black tabular-nums"
                    style={{ color: theme.accentHex }}
                  >
                    {analytics.totalEvents}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">推定時間</p>
                  <p className="font-display mt-0.5 text-2xl font-black text-white tabular-nums">
                    {analytics.estimatedTotalHours}h
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">会場数</p>
                  <p className="font-display mt-0.5 text-2xl font-black text-white tabular-nums">
                    {analytics.uniqueVenuesCount}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-mono text-[11px] text-zinc-400">TOP 5 ARTISTS</p>
                {analytics.topArtists.slice(0, 5).map((a, i) => (
                  <div key={a.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-white">
                      {i + 1}. {a.name}
                    </span>
                    <span className="font-mono text-zinc-300 tabular-nums shrink-0">{a.count}回</span>
                  </div>
                ))}
              </div>

              {analytics.topVenues[0] && (
                <div className="border-t border-white/15 pt-3">
                  <p className="font-mono text-[11px] text-zinc-400">HOME VENUE · TYPE</p>
                  <p className="mt-0.5 truncate text-xs font-bold text-white">
                    {analytics.topVenues[0].name}（{analytics.topVenues[0].count}回）
                  </p>
                  <p className="mt-0.5 truncate text-xs" style={{ color: theme.secondaryHex }}>
                    {analytics.persona.title}
                  </p>
                </div>
              )}
            </div>

            <div className="pointer-events-auto relative z-30 grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={(e) => {
                  e.stopPropagation();
                  onExportPng('story');
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap ${theme.buttonClass}`}
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isExporting ? '生成中...' : 'PNG保存'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyShareText();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
              >
                {copiedShare ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>コピー済</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>テキストコピー</span>
                  </>
                )}
              </button>
            </div>
          </div>
        );
    }
  };

  const renderStoryCard = (fullscreenMode: boolean) => (
    <div
      data-testid={fullscreenMode ? 'story-stage-fullscreen' : 'story-stage'}
      data-slide={slideIndex}
      data-style={style}
      onClick={(e) => {
        if (fullscreenMode) {
          e.stopPropagation();
        }
      }}
      className={`relative flex flex-col overflow-hidden bg-gradient-to-b ${gradientClass} shadow-2xl ${
        fullscreenMode
          ? 'h-[100dvh] w-full rounded-none border-0 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:h-[min(92dvh,840px)] sm:w-auto sm:aspect-[9/16] sm:rounded-3xl sm:border sm:border-white/15 sm:p-7'
          : 'aspect-[9/15] sm:aspect-[9/16] w-full max-w-[356px] rounded-3xl border border-white/15 p-5 sm:p-6'
      }`}
    >
      {/* Cover slide gets bespoke atmospheric concert photo */}
      {slideIndex === 0 && !bgFailed && (
        <>
          <img
            src={theme.heroImage}
            alt="コンサート会場の背景"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/45" />
        </>
      )}

      {slideIndex > 0 && renderSlideGraphicDecoration()}

      {/* Top Progress Segments */}
      <div className="relative z-30 flex items-center gap-1.5" role="tablist" aria-label="スライド進行状況">
        {SLIDE_META.map((slide, idx) => {
          const segmentState = getSegmentVisualState(idx, playback);
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === slideIndex}
              aria-label={`スライド ${idx + 1}: ${slide.title}`}
              onClick={() => handleSelectSlide(idx)}
              className="group relative h-6 flex-1 flex items-center focus-visible:outline-none"
            >
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25">
                {segmentState === 'seeking' ? (
                  <span
                    key={`${slide.id}-${playback.epoch}`}
                    data-testid={`story-progress-active-${fullscreenMode ? 'fullscreen' : 'inline'}`}
                    data-playing={isPlaying ? 'true' : 'false'}
                    className="animate-story-progress block h-full w-full rounded-full"
                    style={{
                      backgroundColor: theme.accentHex,
                      animationDuration: `${AUTO_ADVANCE_MS}ms`,
                      animationDelay: `-${playback.barOriginMs}ms`,
                      animationPlayState: isPlaying ? 'running' : 'paused',
                    }}
                  />
                ) : (
                  <span
                    className="block h-full rounded-full transition-all duration-300"
                    style={{
                      width: segmentState === 'upcoming' ? '0%' : '100%',
                      backgroundColor: segmentState === 'active-static' ? theme.accentHex : '#ffffff',
                    }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Slim Story Header Bar (Fullscreen toggle / Close & Play controls) */}
      <div className="relative z-30 mb-3 mt-1 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-white/65 tabular-nums">
          {slideIndex + 1} / {totalSlides}
        </span>

        <div className="flex items-center gap-1.5">
          {fullscreenMode && (
            <>
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? '一時停止' : '自動再生'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition-colors hover:bg-black/55 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                aria-label="最初から見直す"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition-colors hover:bg-black/55 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreenSynced(false)}
                aria-label="全画面表示を閉じる"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          )}

          {!fullscreenMode && (
            <button
              type="button"
              onClick={() => setFullscreenSynced(true)}
              aria-label="全画面で再生"
              title="全画面表示 (F)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-black/30 text-white/80 backdrop-blur-sm transition-colors hover:bg-black/55 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Instagram Stories style left/right tap zones */}
      <button
        type="button"
        onClick={goPrev}
        disabled={slideIndex === 0}
        aria-label="前のスライドに戻る"
        className="absolute inset-y-0 left-0 top-20 z-10 w-1/2 cursor-pointer bg-transparent transition-colors active:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50 disabled:cursor-default"
      />
      <button
        type="button"
        onClick={goNext}
        disabled={slideIndex === totalSlides - 1}
        aria-label="次のスライドに進む"
        className="absolute inset-y-0 right-0 top-20 z-10 w-1/2 cursor-pointer bg-transparent transition-colors active:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50 disabled:cursor-default"
      />

      {/* Active Slide Content (passes taps through to left/right zones except explicit buttons) */}
      <div className="pointer-events-none relative z-20 flex flex-1 flex-col select-none">
        {renderSlideBody()}
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-4 lg:py-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Story Stage */}
        <div className="flex flex-col items-center lg:col-span-6 xl:col-span-5">
          {renderStoryCard(false)}

          {/* Story Controls Bar */}
          <div className="mt-3.5 flex w-full max-w-[356px] items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={slideIndex === 0}
              aria-label="前のスライド"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm font-semibold text-white transition-colors hover:border-white/30 disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-100 transition-colors hover:border-white/30 whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>一時停止</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>自動再生</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setFullscreenSynced(true)}
                aria-label="ストーリーを全画面表示"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 px-3 text-xs font-semibold text-zinc-100 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>全画面</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                aria-label="最初から見直す"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-zinc-900 text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={goNext}
              disabled={slideIndex === totalSlides - 1}
              aria-label="次のスライド"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm font-semibold text-white transition-colors hover:border-white/30 disabled:opacity-35"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Side Panel (Desktop Chapter Rail + Quick Export) */}
        <div className="space-y-6 lg:col-span-6 xl:col-span-7">
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-zinc-400">ストーリーチャプター</p>
                <h3 className="font-display mt-1 text-xl font-bold text-white">
                  {profile.displayName} の {year}年 Recap
                </h3>
              </div>
              <span className="font-mono text-sm font-bold text-zinc-300 tabular-nums">
                {slideIndex + 1} / {totalSlides}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SLIDE_META.map((slide, idx) => {
                const isCurrent = idx === slideIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => handleSelectSlide(idx, true)}
                    className={`flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
                      isCurrent
                        ? 'border-white/40 bg-zinc-900 text-white'
                        : 'border-white/10 bg-zinc-950 text-zinc-400 hover:border-white/25 hover:text-zinc-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="font-mono text-xs font-bold tabular-nums shrink-0"
                        style={{ color: isCurrent ? theme.accentHex : '#71717a' }}
                      >
                        0{idx + 1}
                      </span>
                      <span className="truncate text-sm font-semibold">{slide.title}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              カード左右タップ・キーボード（← / →）でスライド切替 · Space で自動再生 · F で全画面表示
            </p>
          </div>

          {/* Share & Export Card */}
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
            <h3 className="font-display text-lg font-bold text-white">
              ポスター画像を保存してシェア
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              高解像度PNGポスターを書き出せます。
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onExportPng('story')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all whitespace-nowrap ${theme.buttonClass}`}
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ストーリー用 (9:16) PNG</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onExportPng('post')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>SNS投稿用 (4:5) PNG</span>
              </button>
              <button
                type="button"
                onClick={onCopyShareText}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                {copiedShare ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>コピーしました</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>X用テキストをコピー</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
      {/* Fullscreen Story Overlay */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ストーリー全画面表示"
          data-testid="story-fullscreen-overlay"
          onClick={() => setFullscreenSynced(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 backdrop-blur-md sm:p-6"
        >
          {/* Desktop flanking previous arrow */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            disabled={slideIndex === 0}
            aria-label="前のスライド"
            className="hidden sm:inline-flex mr-5 h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-zinc-900/90 text-white transition-colors hover:border-white/35 hover:bg-zinc-800 disabled:opacity-25"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>

          {renderStoryCard(true)}

          {/* Desktop flanking next arrow */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            disabled={slideIndex === totalSlides - 1}
            aria-label="次のスライド"
            className="hidden sm:inline-flex ml-5 h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-zinc-900/90 text-white transition-colors hover:border-white/35 hover:bg-zinc-800 disabled:opacity-25"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
