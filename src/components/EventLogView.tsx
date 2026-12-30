import { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import type { EventernoteEvent, RecapStyle } from '../types/recap';
import { RECAP_THEMES } from '../utils/recapThemes';

interface EventLogViewProps {
  events: EventernoteEvent[];
  year: number;
  style: RecapStyle;
  initialMonthFilter?: number | null;
}

export function EventLogView({
  events,
  year,
  style,
  initialMonthFilter = null,
}: EventLogViewProps) {
  const [query, setQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<number | null>(initialMonthFilter);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const theme = RECAP_THEMES[style];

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

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {year}年の参加イベント一覧
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
              表示中: {filteredEvents.length}件 / 全{events.length}件
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="並び順"
              className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => setSortOrder('desc')}
                aria-pressed={sortOrder === 'desc'}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'desc' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                新しい順
              </button>
              <button
                type="button"
                onClick={() => setSortOrder('asc')}
                aria-pressed={sortOrder === 'asc'}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'asc' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                古い順
              </button>
            </div>

            <div className="relative w-full sm:w-72">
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
                onChange={(e) => setQuery(e.target.value)}
                placeholder="イベント名・会場・出演者で検索"
                className="h-11 w-full rounded-xl border border-white/15 bg-zinc-900 pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="検索条件をクリア"
                  onClick={() => setQuery('')}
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
            onClick={() => setMonthFilter(null)}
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
                onClick={() => setMonthFilter(m)}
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

        {/* Event List */}
        <div className="mt-6 divide-y divide-white/10">
          {filteredEvents.map((ev) => (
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

                {ev.artists.length > 0 && (
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {ev.artists.slice(0, 8).join(' · ')}
                    {ev.artists.length > 8 ? ` ほか ${ev.artists.length - 8}名` : ''}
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
          ))}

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
      </div>
    </section>
  );
}
