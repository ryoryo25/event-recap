import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Disc3,
  Download,
  ExternalLink,
  FileCode2,
  Play,
  Search,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import type { RecapStyle } from '../types/recap';
import { RECAP_STYLE_LIST, RECAP_THEMES } from '../utils/recapThemes';
import {
  buildEventernoteEventsUrl,
  extractEventernoteUserId,
} from '../utils/eventernoteShared';
import { getSavedWorkerUrl, saveWorkerUrl } from '../utils/recapClient';

interface LandingViewProps {
  initialUserId: string;
  selectedYear: number;
  selectedStyle: RecapStyle;
  recentUsers: string[];
  isLoading: boolean;
  errorMessage: string | null;
  suggestHtmlImport?: boolean;
  onSelectStyle: (style: RecapStyle) => void;
  onGenerate: (userIdInput: string, year: number) => void;
  onImportHtml: (html: string, year: number, fallbackUserId?: string) => void;
  onTryDemo: (year: number) => void;
}

const SELECTABLE_YEARS = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];

type InputMode = 'fetch' | 'html';

export function LandingView({
  initialUserId,
  selectedYear,
  selectedStyle,
  recentUsers,
  isLoading,
  errorMessage,
  suggestHtmlImport = false,
  onSelectStyle,
  onGenerate,
  onImportHtml,
  onTryDemo,
}: LandingViewProps) {
  const [inputMode, setInputMode] = useState<InputMode>('fetch');
  const [userIdInput, setUserIdInput] = useState(initialUserId);
  const [year, setYear] = useState(selectedYear);
  const [htmlInput, setHtmlInput] = useState('');
  const [workerUrlInput, setWorkerUrlInput] = useState(() => getSavedWorkerUrl());
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTheme = RECAP_THEMES[selectedStyle];
  const parsedHelperId = extractEventernoteUserId(userIdInput) ?? 'ry_2_hinata';
  const directEventernoteUrl = buildEventernoteEventsUrl(parsedHelperId, year);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputMode === 'fetch') {
      const cleaned = extractEventernoteUserId(userIdInput);
      if (!cleaned) {
        setValidationError(
          'イベンターノートのユーザーID（例: ry_2_hinata）またはイベント一覧URLを入力してください。'
        );
        return;
      }
      setValidationError(null);
      onGenerate(cleaned, year);
      return;
    }

    if (!htmlInput.trim()) {
      setValidationError(
        'イベンターノートの参加イベント一覧HTMLファイルを選択するか、HTMLソースを貼り付けてください。'
      );
      return;
    }
    setValidationError(null);
    onImportHtml(htmlInput, year, extractEventernoteUserId(userIdInput) ?? undefined);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setHtmlInput(text);
      setUploadedFileName(file.name);
      setValidationError(null);
    } catch {
      setValidationError('HTMLファイルの読み込みに失敗しました。');
    }
  };

  const handleSampleUserClick = (sampleId: string, sampleYear: number) => {
    setInputMode('fetch');
    setUserIdInput(sampleId);
    setYear(sampleYear);
    setValidationError(null);
    onGenerate(sampleId, sampleYear);
  };

  const displayError = validationError || errorMessage;

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-24">
      {/* Split-Screen Hero */}
      <section
        id="generator"
        className="grid grid-cols-1 gap-10 pt-10 pb-16 lg:grid-cols-12 lg:items-stretch lg:gap-12 lg:pt-14"
      >
        {/* Left Column: Headline + Generator Form */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-sm font-medium text-zinc-400">
              Eventernote 年間振り返りジェネレーター
            </p>
            <h1 className="font-display mt-3 text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.12]">
              1年間の現場の記憶を、
              <br className="hidden sm:block" />
              <span className={activeTheme.accentTextClass}>最高のRecap</span>に。
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400">
              イベンターノートのユーザーIDと年を選ぶだけで、参戦数・推定ライブ時間・月別推移・最多アーティスト・ホーム会場を自動集計。Spotify・Apple Music・YouTube風のストーリー＆保存用ポスターを作成できます。
            </p>
          </div>

          {/* Generator Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="mt-8 rounded-2xl border border-white/10 bg-zinc-950/90 p-5 sm:p-7"
          >
            {/* Input Method Switcher */}
            <div
              role="tablist"
              aria-label="データ読み込み方法"
              className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-zinc-900 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'fetch'}
                onClick={() => {
                  setInputMode('fetch');
                  setValidationError(null);
                }}
                className={`min-h-[38px] rounded-lg px-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  inputMode === 'fetch'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                IDから自動取得
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'html'}
                onClick={() => {
                  setInputMode('html');
                  setValidationError(null);
                }}
                className={`min-h-[38px] rounded-lg px-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  inputMode === 'html'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                HTMLから作成（静的環境対応）
              </button>
            </div>

            {inputMode === 'fetch' ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label
                    htmlFor="eventernote-user-id"
                    className="block text-sm font-semibold text-zinc-200"
                  >
                    イベンターノート ユーザーID または URL
                  </label>
                  <div className="relative mt-2">
                    <User
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                    />
                    <input
                      id="eventernote-user-id"
                      name="userId"
                      type="text"
                      value={userIdInput}
                      onChange={(e) => {
                        setUserIdInput(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder="例: ry_2_hinata または URLを貼り付け"
                      autoComplete="username"
                      aria-invalid={Boolean(displayError)}
                      aria-describedby={displayError ? 'form-error-message' : 'user-id-hint'}
                      className="h-12 w-full rounded-xl border border-white/15 bg-zinc-900 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none focus:ring-2 focus:ring-white/20"
                    />
                  </div>
                  <p id="user-id-hint" className="mt-1.5 text-xs text-zinc-500">
                    eventernote.com/users/以降のID、またはイベント一覧ページのURLに対応
                  </p>
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="recap-year"
                    className="block text-sm font-semibold text-zinc-200"
                  >
                    対象の年
                  </label>
                  <div className="relative mt-2">
                    <Calendar
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                    />
                    <select
                      id="recap-year"
                      name="year"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="h-12 w-full appearance-none rounded-xl border border-white/15 bg-zinc-900 pl-10 pr-9 text-sm font-semibold text-white tabular-nums focus:border-white/50 focus:outline-none focus:ring-2 focus:ring-white/20"
                    >
                      {SELECTABLE_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}年
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="html-helper-user-id"
                      className="block text-xs font-semibold text-zinc-300"
                    >
                      1. 対象IDと年を選んでページを開く
                    </label>
                    <input
                      id="html-helper-user-id"
                      type="text"
                      value={userIdInput}
                      onChange={(e) => setUserIdInput(e.target.value)}
                      placeholder="例: ry_2_hinata"
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-zinc-900 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-5 flex items-end gap-2">
                    <select
                      aria-label="HTML読み込み対象の年"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="h-10 w-24 rounded-xl border border-white/15 bg-zinc-900 px-2.5 text-xs font-semibold text-white tabular-nums focus:border-white/40 focus:outline-none"
                    >
                      {SELECTABLE_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}年
                        </option>
                      ))}
                    </select>
                    <a
                      href={directEventernoteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 px-3 text-xs font-semibold text-zinc-100 transition-colors hover:border-white/35 hover:text-white whitespace-nowrap"
                    >
                      <span>ページを開く</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="eventernote-html-source"
                      className="text-xs font-semibold text-zinc-300"
                    >
                      2. 保存した .html を選択、またはHTMLソースを貼り付け
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".html,.htm,text/html"
                      onChange={handleFileChange}
                      className="sr-only"
                      id="eventernote-html-file"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {uploadedFileName ? `選択済: ${uploadedFileName}` : '.htmlファイルを選択'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    id="eventernote-html-source"
                    rows={4}
                    value={htmlInput}
                    onChange={(e) => {
                      setHtmlInput(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder="開いたページをブラウザで保存（Cmd+S / Ctrl+S）して上のボタンから読み込むか、ページソースをここに貼り付けてください。すべてブラウザ内で完結します。"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-zinc-900 p-3 text-xs font-mono text-zinc-200 placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Style Segmented Selector */}
            <div className="mt-5">
              <span className="block text-sm font-semibold text-zinc-200">
                デザインスタイル
              </span>
              <div
                role="group"
                aria-label="デザインスタイル選択"
                className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-900 p-1.5 border border-white/10"
              >
                {RECAP_STYLE_LIST.map((item) => {
                  const isActive = item.id === selectedStyle;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setHeroImgFailed(false);
                        onSelectStyle(item.id);
                      }}
                      aria-pressed={isActive}
                      className={`min-h-[42px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                        isActive
                          ? 'bg-white text-zinc-950 shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {displayError && (
              <div
                id="form-error-message"
                role="alert"
                className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
              >
                <p>{displayError}</p>
                {suggestHtmlImport && inputMode === 'fetch' && (
                  <div className="mt-3 space-y-2.5 border-t border-rose-500/25 pt-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <label htmlFor="worker-url-quick-input" className="sr-only">
                        Cloudflare Worker URL
                      </label>
                      <input
                        id="worker-url-quick-input"
                        type="url"
                        value={workerUrlInput}
                        onChange={(e) => setWorkerUrlInput(e.target.value)}
                        placeholder="https://eventrecap-proxy.xxx.workers.dev"
                        className="h-9 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-mono text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const saved = saveWorkerUrl(workerUrlInput);
                          if (!saved) {
                            setValidationError(
                              '有効な https:// から始まる Cloudflare Worker URL を入力してください。'
                            );
                            return;
                          }
                          const cleaned = extractEventernoteUserId(userIdInput);
                          if (cleaned) {
                            setValidationError(null);
                            onGenerate(cleaned, year);
                          }
                        }}
                        className="h-9 rounded-lg bg-white px-3.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-zinc-200 whitespace-nowrap shrink-0"
                      >
                        Workerを設定して再試行
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('html');
                        setValidationError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-white underline underline-offset-4"
                    >
                      <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>または「HTMLから作成」タブへ切り替える</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Primary CTA + Quick Samples */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={isLoading}
                className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm sm:text-base font-bold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-60 ${activeTheme.buttonClass}`}
              >
                {inputMode === 'fetch' ? (
                  <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <FileCode2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isLoading
                    ? 'イベントを集計中...'
                    : inputMode === 'fetch'
                      ? 'Recapを作成する'
                      : 'HTMLからRecapを作成'}
                </span>
                {!isLoading && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => onTryDemo(year)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-50"
              >
                <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>デモデータで体験</span>
              </button>
            </div>

            {/* Quick Try & Recent Users */}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-xs text-zinc-400">
              <span>すぐ試す:</span>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => handleSampleUserClick('ry_2_hinata', 2026)}
                className="font-mono text-zinc-200 underline decoration-zinc-600 underline-offset-4 transition-colors hover:text-white hover:decoration-white"
              >
                ry_2_hinata (2026)
              </button>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => handleSampleUserClick('ry_2_hinata', 2025)}
                className="font-mono text-zinc-200 underline decoration-zinc-600 underline-offset-4 transition-colors hover:text-white hover:decoration-white"
              >
                ry_2_hinata (2025)
              </button>
              {recentUsers.filter((id) => id !== 'ry_2_hinata').slice(0, 3).map((uid) => (
                <React.Fragment key={uid}>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleSampleUserClick(uid, year)}
                    className="font-mono text-zinc-300 underline decoration-zinc-700 underline-offset-4 transition-colors hover:text-white"
                  >
                    @{uid}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </form>
        </div>

        {/* Right Column: Live Stylized Poster Preview */}
        <div className="lg:col-span-5 flex flex-col">
          <div
            className="relative flex flex-1 min-h-[460px] lg:min-h-full flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8"
            data-testid="landing-style-preview"
            data-style={selectedStyle}
          >
            {!heroImgFailed ? (
              <img
                src={activeTheme.heroImage}
                alt="ライブ会場のステージ照明と観客のペンライト"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
              />
            ) : (
              <div
                className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${activeTheme.slideGradients[0]}`}
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/55 to-black/35" />

            <div className="relative z-10 flex items-center justify-between text-xs font-mono text-zinc-300">
              <span className="font-bold tracking-wider" style={{ color: activeTheme.accentHex }}>
                EVENTRECAP {year}
              </span>
              <span>{activeTheme.shortLabel}</span>
            </div>

            <div className="relative z-10 my-auto py-8">
              <p className="text-xs font-medium text-zinc-300">
                年間ライブ＆イベント参戦レポート
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className="font-display text-7xl font-black tracking-tight tabular-nums"
                  style={{ color: activeTheme.accentHex }}
                >
                  96
                </span>
                <span className="font-display text-2xl font-bold text-white">EVENTS</span>
              </div>
              <p className="mt-2 text-sm text-zinc-200">
                推定 415時間 · 最多 8月（13回） · 12ヶ月連続参戦
              </p>

              <div className="mt-6 flex items-end gap-1.5 h-16" aria-hidden="true">
                {[42, 58, 70, 62, 50, 74, 82, 100, 68, 54, 65, 88].map((pct, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t-sm transition-all duration-300"
                    style={{
                      height: `${pct}%`,
                      backgroundColor:
                        i === 7 ? activeTheme.accentHex : 'rgba(255, 255, 255, 0.28)',
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="relative z-10 border-t border-white/15 pt-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-zinc-400">TOP ARTIST / HOME VENUE</p>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    推しグループ #1 · 幕張メッセ 国際展示場
                  </p>
                </div>
                <span className="font-mono text-xs text-zinc-400 shrink-0">9:16 PNG</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Style Comparison Strip */}
      <section id="styles" className="border-t border-white/10 py-14">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              3つのミュージックRecapスタイル
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              生成後いつでもワンクリックでデザインを切り替えられます。
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {RECAP_STYLE_LIST.map((item) => {
            const isSelected = item.id === selectedStyle;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setHeroImgFailed(false);
                  onSelectStyle(item.id);
                }}
                className={`group text-left rounded-2xl border p-6 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  isSelected
                    ? 'border-white/35 bg-zinc-900/90'
                    : 'border-white/10 bg-zinc-950 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="h-3 w-12 rounded-sm"
                    style={{
                      background: `linear-gradient(90deg, ${item.accentHex}, ${item.secondaryHex})`,
                    }}
                  />
                  <span className="font-mono text-xs text-zinc-400">
                    {isSelected ? '選択中' : item.tagline}
                  </span>
                </div>
                <h3 className="font-display mt-5 text-lg font-bold text-white">
                  {item.label}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Metrics Explanation Row */}
      <section id="metrics" className="border-t border-white/10 pt-14">
        <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          イベンターノートから自動集計される内容
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Disc3 className="h-5 w-5 text-zinc-300" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-white">
              最多アーティスト & 会場
            </h3>
            <p className="text-sm leading-relaxed text-zinc-400">
              登録イベントの出演者タグと会場データから、その年いちばん足を運んだ推しとホーム会場をランキング化。
            </p>
          </div>
          <div className="space-y-2">
            <Calendar className="h-5 w-5 text-zinc-300" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-white">
              月別推移 & 現場回し記録
            </h3>
            <p className="text-sm leading-relaxed text-zinc-400">
              1月〜12月の参戦グラフ、最盛期、連続参戦月数、昼夜公演や同日複数参戦（回し）の日数まで可視化。
            </p>
          </div>
          <div className="space-y-2">
            <Sparkles className="h-5 w-5 text-zinc-300" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-white">
              推定参戦時間 & タイプ診断
            </h3>
            <p className="text-sm leading-relaxed text-zinc-400">
              開演・終演時刻から年間ライブ滞在時間を試算し、実データに基づいた「現場タイプ」を判定します。
            </p>
          </div>
          <div className="space-y-2">
            <Download className="h-5 w-5 text-zinc-300" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-white">
              SNSシェア用 PNG書き出し
            </h3>
            <p className="text-sm leading-relaxed text-zinc-400">
              ストーリー向け（9:16）とタイムライン向け（4:5）の高解像度PNGポスターをブラウザ上で即座に生成。
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
