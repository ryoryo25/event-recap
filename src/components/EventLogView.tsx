import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  LayoutList,
  Pencil,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { EventernoteEvent, RankedItem, RecapStyle } from '../types/recap';
import { RECAP_THEMES } from '../utils/recapThemes';
import { inferGroupStructure } from '../utils/artistAggregation';
import { buildArtistCountMap, buildAttendanceList } from '../utils/attendanceListFormatter';

interface EventLogViewProps {
  events: EventernoteEvent[];
  year: number;
  style: RecapStyle;
  initialMonthFilter?: number | null;
  favoriteArtists?: string[];
  topArtists?: RankedItem[];
}

export function EventLogView({
  events,
  year,
  style,
  initialMonthFilter = null,
  favoriteArtists = [],
  topArtists = [],
}: EventLogViewProps) {
  const [query, setQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<number | null>(initialMonthFilter);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [displayMode, setDisplayMode] = useState<'cards' | 'text'>('cards');
  const [bracketGroup, setBracketGroup] = useState(false);
  const [deduplicateTitlePrefix, setDeduplicateTitlePrefix] = useState(true);
  const [multiGroup, setMultiGroup] = useState(true);
  const [isEditingText, setIsEditingText] = useState(false);
  const [customText, setCustomText] = useState<string | null>(null);
  const [copiedList, setCopiedList] = useState(false);
  const theme = RECAP_THEMES[style];

  const artistCounts = useMemo(
    () => buildArtistCountMap(events, topArtists),
    [events, topArtists]
  );

  const groupStructure = useMemo(
    () => inferGroupStructure(events, favoriteArtists),
    [events, favoriteArtists]
  );

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = events.filter((ev) => {
      if (monthFilter !== null && ev.month !== monthFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.artists.some((a) => a.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const cmp = a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '');
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [events, monthFilter, query, sortOrder]);

  const { entries: attendanceEntries, text: generatedListText } = useMemo(
    () =>
      buildAttendanceList(
        filteredEvents,
        { favoriteArtists, topArtists, artistCounts, groupStructure },
        { bracketGroup, deduplicateTitlePrefix, multiGroup }
      ),
    [
      filteredEvents,
      favoriteArtists,
      topArtists,
      artistCounts,
      groupStructure,
      bracketGroup,
      deduplicateTitlePrefix,
      multiGroup,
    ]
  );

  const activeListText = isEditingText && customText !== null ? customText : generatedListText;

  const handleSwitchDisplayMode = (mode: 'cards' | 'text') => {
    setDisplayMode(mode);
    if (mode === 'text') {
      // Yearly text logs are naturally read chronologically (Jan -> Dec)
      setSortOrder('asc');
    }
  };

  const handleToggleEditMode = () => {
    if (!isEditingText) {
      setCustomText(generatedListText);
      setIsEditingText(true);
    } else {
      setIsEditingText(false);
      setCustomText(null);
    }
  };

  const handleCopyTextList = async () => {
    if (!activeListText) return;
    try {
      await navigator.clipboard.writeText(activeListText);
      setCopiedList(true);
      window.setTimeout(() => setCopiedList(false), 2500);
    } catch {
      const el = document.createElement('textarea');
      el.value = activeListText;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedList(true);
      window.setTimeout(() => setCopiedList(false), 2500);
    }
  };

  const handleDownloadTxt = () => {
    if (!activeListText) return;
    const blob = new Blob([`${activeListText}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix = monthFilter !== null ? `-${String(monthFilter).padStart(2, '0')}` : '';
    link.download = `eventrecap-${year}${suffix}-list.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {year}年の参加イベント一覧
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
              表示中: {filteredEvents.length}件 / 全{events.length}件
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Display Mode Toggle: Cards vs MM/dd Text List */}
            <div
              role="group"
              aria-label="表示形式"
              className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSwitchDisplayMode('cards')}
                aria-pressed={displayMode === 'cards'}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  displayMode === 'cards' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>詳細リスト</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchDisplayMode('text')}
                aria-pressed={displayMode === 'text'}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  displayMode === 'text' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>テキスト一覧</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="並び順"
              className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setSortOrder('asc');
                  setCustomText(null);
                  setIsEditingText(false);
                }}
                aria-pressed={sortOrder === 'asc'}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'asc' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                古い順
              </button>
              <button
                type="button"
                onClick={() => {
                  setSortOrder('desc');
                  setCustomText(null);
                  setIsEditingText(false);
                }}
                aria-pressed={sortOrder === 'desc'}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'desc' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                新しい順
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              />
              <label htmlFor="event-log-search" className="sr-only">
                イベント名・会場・出演者で絞り込み
              </label>
              <input
                id="event-log-search"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCustomText(null);
                  setIsEditingText(false);
                }}
                placeholder="イベント名・会場・出演者で検索"
                className="h-10 w-full rounded-xl border border-white/15 bg-zinc-900 pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="検索条件をクリア"
                  onClick={() => {
                    setQuery('');
                    setCustomText(null);
                    setIsEditingText(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Month Filter Bar */}
        <div
          role="group"
          aria-label="月で絞り込み"
          className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            onClick={() => {
              setMonthFilter(null);
              setCustomText(null);
              setIsEditingText(false);
            }}
            aria-pressed={monthFilter === null}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              monthFilter === null
                ? 'bg-white text-zinc-950'
                : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            すべて
          </button>
          {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => {
            const count = events.filter((e) => e.month === m).length;
            const active = monthFilter === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMonthFilter(m);
                  setCustomText(null);
                  setIsEditingText(false);
                }}
                aria-pressed={active}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-white text-zinc-950'
                    : count > 0
                      ? 'bg-zinc-900 text-zinc-300 hover:text-white'
                      : 'bg-zinc-900/50 text-zinc-600 hover:text-zinc-400'
                }`}
              >
                {m}月 ({count})
              </button>
            );
          })}
        </div>

        {/* Formatted Text List View (MM/dd グループ名 イベント名) */}
        {displayMode === 'text' ? (
          <div className="mt-6">
            <div className="flex flex-col gap-3 rounded-t-xl border border-white/10 bg-zinc-900/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-300">
                <span className="font-mono text-zinc-400">
                  形式: {bracketGroup ? 'MM/dd [グループ名] イベント名' : 'MM/dd グループ名 イベント名'}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={multiGroup}
                    onChange={(e) => {
                      setMultiGroup(e.target.checked);
                      setCustomText(null);
                      setIsEditingText(false);
                    }}
                    className="h-3.5 w-3.5 rounded border-white/25 bg-zinc-950 accent-white"
                  />
                  <span>複数グループ表示</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={bracketGroup}
                    onChange={(e) => {
                      setBracketGroup(e.target.checked);
                      setCustomText(null);
                      setIsEditingText(false);
                    }}
                    className="h-3.5 w-3.5 rounded border-white/25 bg-zinc-950 accent-white"
                  />
                  <span>[ ]で囲む</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={deduplicateTitlePrefix}
                    onChange={(e) => {
                      setDeduplicateTitlePrefix(e.target.checked);
                      setCustomText(null);
                      setIsEditingText(false);
                    }}
                    className="h-3.5 w-3.5 rounded border-white/25 bg-zinc-950 accent-white"
                  />
                  <span>重複グループ名を省略</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleEditMode}
                  aria-pressed={isEditingText}
                  disabled={attendanceEntries.length === 0}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                    isEditingText
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/15 bg-zinc-950 text-zinc-300 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {isEditingText ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>自動生成に戻す</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>手動編集</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  disabled={!activeListText}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950 px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>.txt保存</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyTextList}
                  disabled={!activeListText}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-all whitespace-nowrap disabled:opacity-50 ${theme.buttonClass}`}
                >
                  {copiedList ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>コピー済</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>一覧をコピー</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {attendanceEntries.length > 0 ? (
              <div className="rounded-b-xl border-x border-b border-white/10 bg-[#09090B] p-3 sm:p-4">
                {isEditingText ? (
                  <div>
                    <label htmlFor="attendance-text-editor" className="sr-only">
                      参戦履歴テキスト一覧を編集
                    </label>
                    <textarea
                      id="attendance-text-editor"
                      value={customText ?? generatedListText}
                      onChange={(e) => setCustomText(e.target.value)}
                      rows={Math.min(24, Math.max(8, attendanceEntries.length + 2))}
                      className="w-full rounded-lg border border-white/15 bg-zinc-950 p-3 font-mono text-xs sm:text-sm leading-relaxed text-zinc-100 focus:border-white/40 focus:outline-none tabular-nums"
                    />
                  </div>
                ) : (
                  <ul
                    aria-label={`${year}年の参戦履歴テキスト一覧`}
                    className="space-y-0.5 font-mono text-xs sm:text-sm leading-relaxed tabular-nums"
                  >
                    {attendanceEntries.map((entry) => (
                      <li
                        key={`${entry.event.id}-${entry.event.date}-${entry.event.title}`}
                        className="rounded-md px-2.5 py-1.5 transition-colors hover:bg-white/[0.04] break-words"
                      >
                        <span className="font-semibold" style={{ color: theme.accentHex }}>
                          {entry.mmdd}
                        </span>
                        {entry.groupName && (
                          <>
                            {' '}
                            <span className="font-semibold text-white">
                              {bracketGroup ? `[${entry.groupName}]` : entry.groupName}
                            </span>
                          </>
                        )}
                        {' '}
                        <span className="text-zinc-300">{entry.displayTitle}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="rounded-b-xl border-x border-b border-white/10 bg-[#09090B] py-12 text-center">
                <p className="text-sm text-zinc-400">条件に一致するイベントは見つかりませんでした。</p>
                {(query || monthFilter !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setMonthFilter(null);
                    }}
                    className="mt-3 text-xs font-semibold text-white underline underline-offset-4"
                  >
                    絞り込みをリセット
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Detailed Card List */
          <div className="mt-6 divide-y divide-white/10">
            {attendanceEntries.map((entry) => {
              const ev = entry.event;
              const otherArtists = ev.artists.filter((a) => !entry.groupNames.includes(a));
              return (
                <article
                  key={`${ev.id}-${ev.date}-${ev.title}`}
                  className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-zinc-400 tabular-nums">
                      <span className="font-semibold" style={{ color: theme.accentHex }}>
                        {ev.date} ({ev.weekday})
                      </span>
                      {ev.startTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            開演 {ev.startTime}
                            {ev.endTime ? ` 〜 ${ev.endTime}` : ''}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{ev.venue}</span>
                    </div>

                    <h3 className="mt-1 text-base font-bold text-white leading-snug">
                      <a
                        href={ev.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 hover:underline underline-offset-4"
                      >
                        <span>{ev.title}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                      </a>
                    </h3>

                    {entry.groupNames.length > 0 && (
                      <p className="mt-1.5 text-xs font-semibold leading-relaxed text-zinc-200">
                        {entry.groupNames.join(' / ')}
                      </p>
                    )}

                    {otherArtists.length > 0 && (
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                        {otherArtists.slice(0, 8).join(' · ')}
                        {otherArtists.length > 8 ? ` ほか ${otherArtists.length - 8}名` : ''}
                      </p>
                    )}
                  </div>

                  {ev.participantCount > 0 && (
                    <div className="shrink-0 text-left sm:text-right">
                      <span className="font-mono text-xs text-zinc-400 tabular-nums">
                        参加者 {ev.participantCount.toLocaleString()}人
                      </span>
                    </div>
                  )}
                </article>
              );
            })}

            {filteredEvents.length === 0 && (
              <div className="py-12 text-center">
                <p className="text-sm text-zinc-400">条件に一致するイベントは見つかりませんでした。</p>
                {(query || monthFilter !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setMonthFilter(null);
                    }}
                    className="mt-3 text-xs font-semibold text-white underline underline-offset-4"
                  >
                    絞り込みをリセット
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
