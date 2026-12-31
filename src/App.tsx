import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Calendar, ListMusic, Loader2, PlaySquare, Search } from 'lucide-react';
import type { RecapResponse, RecapStyle, RecapViewMode } from './types/recap';
import { buildDemoRecapResponse } from './data/demoRecapData';
import { RECAP_THEMES, buildShareText } from './utils/recapThemes';
import { exportRecapPosterPng, type PosterFormat } from './utils/posterCanvas';
import {
  fetchRecapWithStaticFallback,
  StaticHostingFetchError,
} from './utils/recapClient';
import { Header } from './components/Header';
import { LandingView } from './components/LandingView';
import { StoryPlayer } from './components/StoryPlayer';
import { DashboardView } from './components/DashboardView';
import { EventLogView } from './components/EventLogView';

const STORAGE_RECENT_KEY = 'eventrecap_recent_users_v1';
const DEFAULT_YEAR = 2026;
const RECAP_STYLE: RecapStyle = 'youtube';

function loadRecentUsers(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecentUser(userId: string): string[] {
  const next = [userId, ...loadRecentUsers().filter((u) => u !== userId)].slice(0, 6);
  try {
    localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export default function App() {
  const [recap, setRecap] = useState<RecapResponse | null>(null);
  const [viewMode, setViewMode] = useState<RecapViewMode>('story');
  const [recentUsers, setRecentUsers] = useState<string[]>(() => loadRecentUsers());
  const [lastUserId, setLastUserId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(DEFAULT_YEAR);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsWorkerConfig, setNeedsWorkerConfig] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [eventMonthFilter, setEventMonthFilter] = useState<number | null>(null);

  const fetchRecap = useCallback(async (userId: string, year: number) => {
    setIsLoading(true);
    setLoadingLabel(`@${userId} の ${year}年 イベント情報をイベンターノートから集計中...`);
    setErrorMessage(null);
    setNeedsWorkerConfig(false);
    setLastUserId(userId);
    setSelectedYear(year);

    try {
      const payload = await fetchRecapWithStaticFallback(userId, year);
      setRecap(payload);
      setViewMode('story');
      setEventMonthFilter(null);
      setRecentUsers(saveRecentUser(payload.profile.userId));
    } catch (error) {
      if (error instanceof StaticHostingFetchError) {
        setNeedsWorkerConfig(true);
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'サーバーとの通信に失敗しました。ネットワーク状況を確認して再度お試しください。'
        );
      }
    } finally {
      setIsLoading(false);
      setLoadingLabel('');
    }
  }, []);

  // Support ?user=...&year=... for direct linking (and ?autostart=1 for automated checks)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart');
    const urlUser = params.get('user');
    const urlYear = Number.parseInt(params.get('year') ?? '', 10);
    const validYear = !Number.isNaN(urlYear) && urlYear >= 2000 && urlYear <= 2035 ? urlYear : DEFAULT_YEAR;

    if (urlUser) {
      fetchRecap(urlUser, validYear);
    } else if (autostart === '1') {
      setSelectedYear(validYear);
      setRecap(buildDemoRecapResponse(validYear));
      setViewMode('story');
      setEventMonthFilter(null);
    }
  }, [fetchRecap]);

  const handleExportPng = async (format: PosterFormat = 'story') => {
    if (!recap) return;
    setIsExporting(true);
    try {
      await exportRecapPosterPng(recap, RECAP_STYLE, format);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyShareText = async () => {
    if (!recap) return;
    const text = buildShareText(recap);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const handleYearSwitch = (nextYear: number) => {
    if (!recap || nextYear === recap.year) return;
    if (recap.isDemo) {
      setSelectedYear(nextYear);
      setRecap(buildDemoRecapResponse(nextYear));
      setEventMonthFilter(null);
    } else {
      fetchRecap(recap.profile.userId, nextYear);
    }
  };

  const handleResetHome = () => {
    setRecap(null);
    setErrorMessage(null);
    setNeedsWorkerConfig(false);
    setViewMode('story');
    setEventMonthFilter(null);
  };

  const activeTheme = RECAP_THEMES[RECAP_STYLE];

  const availableYearsForSelector = recap
    ? Array.from(
        new Set([
          recap.year,
          ...(recap.profile.availableYears.length > 0
            ? recap.profile.availableYears
            : [2026, 2025, 2024, 2023, 2022]),
        ])
      ).sort((a, b) => b - a)
    : [];

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <Header onResetHome={handleResetHome} />

      {/* Fullscreen Loading Overlay when fetching */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950 p-7 text-center">
            <Loader2
              className="mx-auto h-9 w-9 animate-spin"
              style={{ color: activeTheme.accentHex }}
              aria-hidden="true"
            />
            <p className="font-display mt-4 text-lg font-bold text-white">
              Recapを生成しています
            </p>
            <p className="mt-2 text-sm text-zinc-400">{loadingLabel}</p>
          </div>
        </div>
      )}

      {!recap ? (
        <LandingView
          initialUserId={lastUserId}
          selectedYear={selectedYear}
          recentUsers={recentUsers}
          isLoading={isLoading}
          errorMessage={errorMessage}
          needsWorkerConfig={needsWorkerConfig}
          onGenerate={fetchRecap}
        />
      ) : (
        <main className="flex-1 pb-24 md:pb-16">
          {/* Workspace Sub-Toolbar: User Info, Year Switcher, Desktop View Tabs */}
          <div className="border-b border-white/10 bg-zinc-950/80">
            <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3.5 md:flex-row md:items-center md:justify-between lg:px-8">
              {/* Left: User identity & year selector */}
              <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-4">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <h1 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                      {recap.profile.displayName}
                    </h1>
                    <span className="font-mono text-xs text-zinc-400 truncate">
                      @{recap.profile.userId}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    {recap.year}年 · {recap.analytics.totalEvents}イベント · 推定{' '}
                    {recap.analytics.estimatedTotalHours}時間
                  </p>
                </div>

                <div className="relative flex items-center shrink-0">
                  <label htmlFor="workspace-year-select" className="sr-only">
                    表示する年を変更
                  </label>
                  <Calendar
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400"
                  />
                  <select
                    id="workspace-year-select"
                    value={recap.year}
                    onChange={(e) => handleYearSwitch(Number(e.target.value))}
                    className="h-9 rounded-lg border border-white/15 bg-zinc-900 pl-8 pr-7 text-xs font-bold text-white tabular-nums focus:border-white/40 focus:outline-none"
                  >
                    {availableYearsForSelector.map((y) => (
                      <option key={y} value={y}>
                        {y}年
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Right: Desktop Workspace Navigation */}
              <div className="hidden md:flex items-center gap-2.5">
                <nav
                  aria-label="表示切替"
                  className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('story');
                      setEventMonthFilter(null);
                    }}
                    aria-pressed={viewMode === 'story'}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                      viewMode === 'story' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    ストーリー再生
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('dashboard');
                      setEventMonthFilter(null);
                    }}
                    aria-pressed={viewMode === 'dashboard'}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                      viewMode === 'dashboard' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    ダッシュボード
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('events')}
                    aria-pressed={viewMode === 'events'}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                      viewMode === 'events' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    参加イベント一覧
                  </button>
                </nav>

                <button
                  type="button"
                  onClick={handleResetHome}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>別ユーザー</span>
                </button>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 lg:px-8">
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
              >
                {errorMessage}
              </div>
            </div>
          )}

          {/* Empty year notice */}
          {recap.analytics.totalEvents === 0 ? (
            <section className="mx-auto max-w-2xl px-4 py-16 text-center">
              <p className="font-mono text-xs text-zinc-400">
                @{recap.profile.userId} · {recap.year}年
              </p>
              <h2 className="font-display mt-3 text-2xl font-bold text-white">
                {recap.year}年の参加イベントは0件でした
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                上の年セレクターから別の年を選ぶか、別のユーザーIDでお試しください。
              </p>
              {recap.profile.availableYears.length > 0 && (
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {recap.profile.availableYears.slice(0, 6).map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => handleYearSwitch(y)}
                      className="min-h-[40px] rounded-lg border border-white/15 bg-zinc-900 px-4 text-sm font-semibold text-white hover:border-white/35 tabular-nums"
                    >
                      {y}年を見る
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <>
              {viewMode === 'story' && (
                <StoryPlayer
                  recap={recap}
                  style={RECAP_STYLE}
                  onExportPng={handleExportPng}
                  onCopyShareText={handleCopyShareText}
                  copiedShare={copiedShare}
                  isExporting={isExporting}
                />
              )}

              {viewMode === 'dashboard' && (
                <DashboardView
                  recap={recap}
                  style={RECAP_STYLE}
                  onExportPng={handleExportPng}
                  onCopyShareText={handleCopyShareText}
                  copiedShare={copiedShare}
                  isExporting={isExporting}
                  onJumpToMonthEvents={(month) => {
                    setEventMonthFilter(month);
                    setViewMode('events');
                  }}
                />
              )}

              {viewMode === 'events' && (
                <EventLogView
                  key={`${recap.profile.userId}-${recap.year}-${eventMonthFilter ?? 'all'}`}
                  events={recap.events}
                  year={recap.year}
                  style={RECAP_STYLE}
                  initialMonthFilter={eventMonthFilter}
                  favoriteArtists={recap.profile.favoriteArtists}
                  topArtists={recap.analytics.topArtists}
                />
              )}
            </>
          )}

          {/* Mobile Bottom Navigation Bar */}
          <nav
            aria-label="モバイル表示切替"
            className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#09090B]/95 backdrop-blur-md md:hidden"
          >
            <div className="grid h-14 grid-cols-3">
              <button
                type="button"
                onClick={() => setViewMode('story')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  viewMode === 'story' ? 'text-white' : 'text-zinc-500'
                }`}
              >
                <PlaySquare className="h-4 w-4" aria-hidden="true" />
                <span>ストーリー</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('dashboard')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  viewMode === 'dashboard' ? 'text-white' : 'text-zinc-500'
                }`}
              >
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                <span>ダッシュボード</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('events')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  viewMode === 'events' ? 'text-white' : 'text-zinc-500'
                }`}
              >
                <ListMusic className="h-4 w-4" aria-hidden="true" />
                <span>一覧 ({recap.events.length})</span>
              </button>
            </div>
          </nav>
        </main>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-white/10 bg-[#09090B] py-8 text-xs text-zinc-500">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>EventRecap — イベンターノート公開参加履歴から年間Recapを作成</p>
          <p>※ 本ツールはイベンターノート非公式の個人振り返りジェネレーターです</p>
        </div>
      </footer>
    </div>
  );
}
