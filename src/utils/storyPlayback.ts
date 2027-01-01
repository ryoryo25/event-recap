export interface StoryPlaybackState {
  slideIndex: number;
  isPlaying: boolean;
  /** True while actively auto-playing or paused mid-slide so the seekbar shows partial fill. */
  isSeekActive: boolean;
  /** Accumulated elapsed milliseconds on the current slide prior to the active play run. */
  elapsedMs: number;
  /** Fixed negative animation-delay offset (ms) for the current animation epoch. */
  barOriginMs: number;
  /** Timestamp (ms) when the active play run began, or null when not actively running. */
  runStartedAt: number | null;
  /** Monotonic counter used to restart the CSS seekbar animation cleanly when needed. */
  epoch: number;
}

export type SegmentVisualState = 'completed' | 'seeking' | 'active-static' | 'upcoming';

export function createInitialPlaybackState(): StoryPlaybackState {
  return {
    slideIndex: 0,
    isPlaying: false,
    isSeekActive: false,
    elapsedMs: 0,
    barOriginMs: 0,
    runStartedAt: null,
    epoch: 0,
  };
}

export function getLiveElapsedMs(
  state: StoryPlaybackState,
  now: number,
  durationMs: number
): number {
  const delta =
    state.isPlaying && state.runStartedAt !== null ? Math.max(0, now - state.runStartedAt) : 0;
  return Math.min(durationMs, Math.max(0, state.elapsedMs + delta));
}

export function getRemainingMs(
  state: StoryPlaybackState,
  now: number,
  durationMs: number
): number {
  return Math.max(0, durationMs - getLiveElapsedMs(state, now, durationMs));
}

export function togglePlayback(
  state: StoryPlaybackState,
  totalSlides: number,
  now: number,
  durationMs: number
): StoryPlaybackState {
  if (state.isPlaying) {
    const liveElapsed = getLiveElapsedMs(state, now, durationMs);
    return {
      ...state,
      isPlaying: false,
      isSeekActive: true,
      elapsedMs: liveElapsed,
      runStartedAt: null,
    };
  }

  // Resume smoothly in-place if paused mid-slide.
  if (state.isSeekActive && state.elapsedMs < durationMs) {
    return {
      ...state,
      isPlaying: true,
      runStartedAt: now,
    };
  }

  // Starting fresh: if already sitting on the final slide, restart from the opening slide.
  const nextSlideIndex = state.slideIndex >= totalSlides - 1 ? 0 : state.slideIndex;
  return {
    slideIndex: nextSlideIndex,
    isPlaying: true,
    isSeekActive: true,
    elapsedMs: 0,
    barOriginMs: 0,
    runStartedAt: now,
    epoch: state.epoch + 1,
  };
}

export function goToSlide(
  state: StoryPlaybackState,
  targetIndex: number,
  totalSlides: number,
  now: number,
  options?: { stopPlayback?: boolean }
): StoryPlaybackState {
  const maxIndex = Math.max(0, totalSlides - 1);
  const clamped = Math.max(0, Math.min(maxIndex, targetIndex));
  const shouldKeepPlaying = state.isPlaying && !options?.stopPlayback;

  return {
    slideIndex: clamped,
    isPlaying: shouldKeepPlaying,
    isSeekActive: shouldKeepPlaying,
    elapsedMs: 0,
    barOriginMs: 0,
    runStartedAt: shouldKeepPlaying ? now : null,
    epoch: state.epoch + 1,
  };
}

export function advanceAutoSlide(
  state: StoryPlaybackState,
  totalSlides: number,
  now: number
): StoryPlaybackState {
  if (state.slideIndex >= totalSlides - 1) {
    return {
      ...state,
      isPlaying: false,
      isSeekActive: false,
      elapsedMs: 0,
      barOriginMs: 0,
      runStartedAt: null,
      epoch: state.epoch + 1,
    };
  }

  return {
    slideIndex: state.slideIndex + 1,
    isPlaying: true,
    isSeekActive: true,
    elapsedMs: 0,
    barOriginMs: 0,
    runStartedAt: now,
    epoch: state.epoch + 1,
  };
}

/**
 * Snapshots live elapsed progress into `barOriginMs` and bumps `epoch` so a newly mounted
 * surface (such as entering or exiting fullscreen) continues from the exact same fill ratio.
 */
export function syncSeekForMount(
  state: StoryPlaybackState,
  now: number,
  durationMs: number
): StoryPlaybackState {
  if (!state.isSeekActive) {
    return state;
  }

  const liveElapsed = getLiveElapsedMs(state, now, durationMs);
  return {
    ...state,
    elapsedMs: liveElapsed,
    barOriginMs: liveElapsed,
    runStartedAt: state.isPlaying ? now : null,
    epoch: state.epoch + 1,
  };
}

export function resetPlayback(state: StoryPlaybackState): StoryPlaybackState {
  return {
    slideIndex: 0,
    isPlaying: false,
    isSeekActive: false,
    elapsedMs: 0,
    barOriginMs: 0,
    runStartedAt: null,
    epoch: state.epoch + 1,
  };
}

export function getSegmentVisualState(
  idx: number,
  state: StoryPlaybackState
): SegmentVisualState {
  if (idx < state.slideIndex) return 'completed';
  if (idx > state.slideIndex) return 'upcoming';
  return state.isSeekActive ? 'seeking' : 'active-static';
}
