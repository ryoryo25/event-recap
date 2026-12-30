import type { RecapStyle, RecapViewMode } from '../types/recap';
import { RECAP_THEMES } from '../utils/recapThemes';

interface HeaderProps {
  hasRecap: boolean;
  viewMode: RecapViewMode;
  style: RecapStyle;
  onChangeView: (mode: RecapViewMode) => void;
  onResetHome: () => void;
  onPrimaryAction: () => void;
  isExporting?: boolean;
}

export function Header({
  hasRecap,
  viewMode,
  style,
  onChangeView,
  onResetHome,
  onPrimaryAction,
  isExporting = false,
}: HeaderProps) {
  const theme = RECAP_THEMES[style];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090B]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={onResetHome}
          className="font-display text-lg font-extrabold tracking-tight text-white transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded"
        >
          EventRecap
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav aria-label="メインナビゲーション" className="hidden md:flex items-center gap-7 text-sm font-medium">
          {hasRecap ? (
            <>
              <button
                type="button"
                onClick={() => onChangeView('story')}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  viewMode === 'story'
                    ? 'text-white border-white'
                    : 'text-zinc-400 border-transparent hover:text-white'
                }`}
              >
                ストーリー再生
              </button>
              <button
                type="button"
                onClick={() => onChangeView('dashboard')}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  viewMode === 'dashboard'
                    ? 'text-white border-white'
                    : 'text-zinc-400 border-transparent hover:text-white'
                }`}
              >
                ダッシュボード
              </button>
              <button
                type="button"
                onClick={() => onChangeView('events')}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  viewMode === 'events'
                    ? 'text-white border-white'
                    : 'text-zinc-400 border-transparent hover:text-white'
                }`}
              >
                参加イベント一覧
              </button>
              <button
                type="button"
                onClick={onResetHome}
                className="whitespace-nowrap shrink-0 py-1 text-zinc-400 transition-colors hover:text-white border-b-2 border-transparent"
              >
                別ユーザー検索
              </button>
            </>
          ) : (
            <>
              <a
                href="#generator"
                className="whitespace-nowrap shrink-0 text-zinc-300 transition-colors hover:text-white"
              >
                Recap作成
              </a>
              <a
                href="#styles"
                className="whitespace-nowrap shrink-0 text-zinc-400 transition-colors hover:text-white"
              >
                3つのスタイル
              </a>
              <a
                href="#metrics"
                className="whitespace-nowrap shrink-0 text-zinc-400 transition-colors hover:text-white"
              >
                集計データ
              </a>
            </>
          )}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={isExporting}
            className={`min-h-[40px] rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-60 ${theme.buttonClass}`}
          >
            {hasRecap ? (isExporting ? '保存中...' : 'PNG画像を保存') : 'サンプルで体験'}
          </button>
        </div>
      </div>
    </header>
  );
}
