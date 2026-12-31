interface HeaderProps {
  onResetHome: () => void;
}

export function Header({ onResetHome }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090B]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onResetHome}
          className="font-display text-lg font-extrabold tracking-tight text-white transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded"
        >
          EventRecap
        </button>
      </div>
    </header>
  );
}
