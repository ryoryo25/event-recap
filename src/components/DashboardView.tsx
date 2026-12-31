import { useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import type { RecapResponse, RecapStyle } from '../types/recap';
import { RECAP_THEMES } from '../utils/recapThemes';
import type { PosterFormat } from '../utils/posterCanvas';

interface DashboardViewProps {
  recap: RecapResponse;
  style: RecapStyle;
  onExportPng: (format: PosterFormat) => void;
  onCopyShareText: () => void;
  copiedShare: boolean;
  isExporting: boolean;
  onJumpToMonthEvents: (month: number) => void;
}

export function DashboardView({
  recap,
  style,
  onExportPng,
  onCopyShareText,
  copiedShare,
  isExporting,
  onJumpToMonthEvents,
}: DashboardViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<number | null>(
    recap.analytics.peakMonth?.month ?? null
  );
  const [posterFormat, setPosterFormat] = useState<PosterFormat>('story');
  const [artistSortMode, setArtistSortMode] = useState<'favorite' | 'count'>('favorite');

  const theme = RECAP_THEMES[style];
  const { profile, year, analytics, events } = recap;

  const displayedTopArtists =
    artistSortMode === 'count' && analytics.topArtistsByCount && analytics.topArtistsByCount.length > 0
      ? analytics.topArtistsByCount.slice(0, 10)
      : analytics.topArtists.slice(0, 10);

  const maxMonthCount = Math.max(1, ...analytics.monthlyCounts.map((m) => m.count));
  const maxWeekdayCount = Math.max(1, ...analytics.weekdayDistribution.map((w) => w.count));
  const topArtistMax = Math.max(1, ...displayedTopArtists.map((a) => a.count));
  const topVenueMax = Math.max(1, analytics.topVenues[0]?.count ?? 1);

  const activeMonthEvents =
    selectedMonth !== null
      ? events
          .filter((e) => e.month === selectedMonth)
          .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''))
      : [];

  return (
    <section className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Top 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5">
          <p className="text-xs font-medium text-zinc-400">年間参戦イベント数</p>
          <p
            className="font-display mt-2 text-4xl font-black tabular-nums"
            style={{ color: theme.accentHex }}
          >
            {analytics.totalEvents}
            <span className="ml-1 text-base font-bold text-zinc-300">回</span>
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            全期間 {profile.totalAllTimeEvents}件の {analytics.shareOfAllTimePct}%
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5">
          <p className="text-xs font-medium text-zinc-400">推定ライブ滞在時間</p>
          <p className="font-display mt-2 text-4xl font-black text-white tabular-nums">
            {analytics.estimatedTotalHours}
            <span className="ml-1 text-base font-bold text-zinc-300">時間</span>
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            {analytics.averageIntervalDays
              ? `平均 ${analytics.averageIntervalDays}日に1回`
              : '記録なし'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5">
          <p className="text-xs font-medium text-zinc-400">訪問会場 / 出演者</p>
          <p className="font-display mt-2 text-4xl font-black text-white tabular-nums">
            {analytics.uniqueVenuesCount}
            <span className="ml-1 text-base font-bold text-zinc-300">会場</span>
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            のべ {analytics.uniqueArtistsCount}組の出演者と遭遇
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5">
          <p className="text-xs font-medium text-zinc-400">連続参戦 / 同日回し</p>
          <p className="font-display mt-2 text-4xl font-black text-white tabular-nums">
            {analytics.longestMonthStreak}
            <span className="ml-1 text-base font-bold text-zinc-300">ヶ月</span>
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            同日複数参戦 {analytics.multiEventDaysCount}日
          </p>
        </div>
      </div>

      {/* Persona Banner */}
      <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p
              className="font-mono text-xs font-bold tracking-widest"
              style={{ color: theme.accentHex }}
            >
              EVENTER TYPE · {analytics.persona.englishTag}
            </p>
            <h2 className="font-display mt-2 text-2xl font-black text-white sm:text-3xl">
              {analytics.persona.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              {analytics.persona.summary}
            </p>
          </div>
          <div className="lg:col-span-5 lg:border-l lg:border-white/10 lg:pl-6">
            <ul className="space-y-2 text-sm text-zinc-200">
              {analytics.persona.reasons.map((reason, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span
                    className="font-mono text-xs font-bold mt-0.5 shrink-0"
                    style={{ color: theme.secondaryHex }}
                  >
                    0{i + 1}.
                  </span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Monthly Timeline & Weekday DNA */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-white">月別参戦タイムライン</h3>
              <p className="text-xs text-zinc-400">
                棒グラフをクリックすると、その月の参加イベントを確認できます
              </p>
            </div>
            {analytics.peakMonth && (
              <span className="font-mono text-xs font-bold text-zinc-200 tabular-nums">
                最多: {analytics.peakMonth.label}（{analytics.peakMonth.count}回）
              </span>
            )}
          </div>

          <div className="mt-6 flex h-44 items-end gap-2">
            {analytics.monthlyCounts.map((m) => {
              const pct =
                m.count > 0 ? Math.max(12, Math.round((m.count / maxMonthCount) * 100)) : 5;
              const isSelected = selectedMonth === m.month;
              const isPeak = analytics.peakMonth?.month === m.month && m.count > 0;
              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonth(m.month)}
                  aria-label={`${m.label}: ${m.count}回`}
                  className="group flex flex-1 flex-col items-center justify-end gap-1.5 h-full focus-visible:outline-none"
                >
                  <span className="font-mono text-xs font-semibold text-zinc-300 tabular-nums">
                    {m.count}
                  </span>
                  <span
                    className={`block w-full rounded-t-md transition-all ${
                      isSelected ? 'ring-2 ring-white/80' : 'group-hover:opacity-90'
                    }`}
                    style={{
                      height: `${pct}%`,
                      backgroundColor:
                        isSelected || isPeak
                          ? theme.accentHex
                          : m.count > 0
                            ? 'rgba(255,255,255,0.38)'
                            : 'rgba(255,255,255,0.1)',
                    }}
                  />
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isSelected ? 'font-bold text-white' : 'text-zinc-400'
                    }`}
                  >
                    {m.month}月
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMonth !== null && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-semibold text-zinc-300">
                  {selectedMonth}月の参戦記録（{activeMonthEvents.length}件）
                </p>
                {activeMonthEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onJumpToMonthEvents(selectedMonth)}
                    className="text-xs font-semibold text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white"
                  >
                    イベント一覧で全部見る
                  </button>
                )}
              </div>
              {activeMonthEvents.length > 0 ? (
                <ul className="mt-2.5 space-y-1.5">
                  {activeMonthEvents.slice(0, 4).map((ev) => (
                    <li
                      key={`${ev.id}-${ev.date}`}
                      className="flex items-baseline justify-between gap-3 text-xs"
                    >
                      <span className="truncate text-zinc-200">
                        <span className="font-mono text-zinc-500 mr-2 tabular-nums">
                          {ev.date.slice(5)} ({ev.weekday})
                        </span>
                        {ev.title}
                      </span>
                      <span className="truncate text-zinc-400 max-w-[140px] shrink-0">
                        {ev.venue}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-zinc-500">この月の参戦記録はありません。</p>
              )}
            </div>
          )}
        </div>

        {/* Weekday & Milestones */}
        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 lg:col-span-4 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white">曜日・時間帯バランス</h3>
            <p className="mt-1 text-xs text-zinc-400 tabular-nums">
              土日 {analytics.weekendRatioPct}% · 平日 {100 - analytics.weekendRatioPct}%
            </p>

            <div className="mt-5 space-y-2.5">
              {analytics.weekdayDistribution.map((w) => {
                const widthPct =
                  w.count > 0 ? Math.max(8, Math.round((w.count / maxWeekdayCount) * 100)) : 2;
                return (
                  <div key={w.weekday} className="flex items-center gap-3 text-xs">
                    <span className="w-5 font-semibold text-zinc-300">{w.weekday}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: w.isWeekend ? theme.accentHex : 'rgba(255,255,255,0.45)',
                        }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-zinc-300 tabular-nums">
                      {w.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-white/10 pt-4 text-xs">
            {analytics.firstEvent && (
              <div>
                <p className="text-zinc-400">
                  参戦はじめ · {analytics.firstEvent.date}
                </p>
                <a
                  href={analytics.firstEvent.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1 font-semibold text-zinc-100 hover:text-white line-clamp-1"
                >
                  <span className="truncate">{analytics.firstEvent.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                </a>
              </div>
            )}
            {analytics.lastEvent && (
              <div>
                <p className="text-zinc-400">
                  参戦納め · {analytics.lastEvent.date}
                </p>
                <a
                  href={analytics.lastEvent.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1 font-semibold text-zinc-100 hover:text-white line-clamp-1"
                >
                  <span className="truncate">{analytics.lastEvent.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Top 10 Artists & Top 10 Venues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-white">最多出演者 TOP 10</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                {analytics.hasFavoriteArtistPriority
                  ? '★ お気に入り優先 · グループ公演はグループ名で集約'
                  : `全 ${analytics.uniqueArtistsCount}組（グループ公演はグループ名で集約）`}
              </p>
            </div>
            {analytics.hasFavoriteArtistPriority && analytics.topArtistsByCount ? (
              <div
                role="group"
                aria-label="出演者ランキングの並び順"
                className="inline-flex rounded-lg border border-white/10 bg-zinc-900 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setArtistSortMode('favorite')}
                  aria-pressed={artistSortMode === 'favorite'}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    artistSortMode === 'favorite'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  お気に入り優先
                </button>
                <button
                  type="button"
                  onClick={() => setArtistSortMode('count')}
                  aria-pressed={artistSortMode === 'count'}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    artistSortMode === 'count'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  回数順
                </button>
              </div>
            ) : (
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                全 {analytics.uniqueArtistsCount}組
              </span>
            )}
          </div>
          <div className="mt-5 space-y-3.5">
            {displayedTopArtists.map((artist, idx) => (
              <div key={artist.name} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span
                      className="font-mono text-xs font-bold tabular-nums w-6 shrink-0"
                      style={{ color: idx < 3 ? theme.accentHex : '#71717a' }}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate font-medium text-zinc-100">{artist.name}</span>
                    {artist.isFavorite && (
                      <span
                        className="shrink-0 text-[11px] font-bold"
                        style={{ color: theme.accentHex }}
                        title="マイページのお気に入り登録"
                        aria-label="お気に入り"
                      >
                        ★
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-zinc-300 tabular-nums shrink-0">
                    {artist.count}回 ({artist.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, Math.round((artist.count / topArtistMax) * 100))}%`,
                      backgroundColor: idx === 0 ? theme.accentHex : 'rgba(255,255,255,0.4)',
                    }}
                  />
                </div>
              </div>
            ))}
            {displayedTopArtists.length === 0 && (
              <p className="text-sm text-zinc-500">出演者データがありません。</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6">
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-lg font-bold text-white">訪問会場 TOP 10</h3>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              全 {analytics.uniqueVenuesCount}会場
            </span>
          </div>
          <div className="mt-5 space-y-3.5">
            {analytics.topVenues.slice(0, 10).map((venue, idx) => (
              <div key={venue.name} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span
                      className="font-mono text-xs font-bold tabular-nums w-6 shrink-0"
                      style={{ color: idx < 3 ? theme.secondaryHex : '#71717a' }}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate font-medium text-zinc-100">{venue.name}</span>
                  </div>
                  <span className="font-mono text-xs text-zinc-300 tabular-nums shrink-0">
                    {venue.count}回 ({venue.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, Math.round((venue.count / topVenueMax) * 100))}%`,
                      backgroundColor: idx === 0 ? theme.secondaryHex : 'rgba(255,255,255,0.4)',
                    }}
                  />
                </div>
              </div>
            ))}
            {analytics.topVenues.length === 0 && (
              <p className="text-sm text-zinc-500">会場データがありません。</p>
            )}
          </div>
        </div>
      </div>

      {/* Share Studio */}
      <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-mono text-xs text-zinc-400">SHARE STUDIO</p>
            <h3 className="font-display mt-1 text-2xl font-extrabold text-white">
              高解像度 Recap ポスターを書き出す
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              サイズを選んでPNGダウンロード、またはX（旧Twitter）投稿用の要約テキストをコピーできます。
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:items-end">
            <div className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setPosterFormat('story')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  posterFormat === 'story'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                ストーリー用 9:16
              </button>
              <button
                type="button"
                onClick={() => setPosterFormat('post')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  posterFormat === 'post'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                投稿用 4:5
              </button>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onExportPng(posterFormat)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all whitespace-nowrap ${theme.buttonClass}`}
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isExporting
                    ? '書き出し中...'
                    : `${posterFormat === 'story' ? '9:16' : '4:5'} PNGをダウンロード`}
                </span>
              </button>
              <button
                type="button"
                onClick={onCopyShareText}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                {copiedShare ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>コピー済</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>テキストをコピー</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
