import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAutoSlide,
  createInitialPlaybackState,
  getLiveElapsedMs,
  getRemainingMs,
  getSegmentVisualState,
  goToSlide,
  resetPlayback,
  syncSeekForMount,
  togglePlayback,
} from './storyPlayback';

const DURATION = 6500;
const TOTAL = 8;

test('initial state renders first segment as active-static and others as upcoming', () => {
  const s = createInitialPlaybackState();
  assert.equal(s.slideIndex, 0);
  assert.equal(s.isPlaying, false);
  assert.equal(getSegmentVisualState(0, s), 'active-static');
  assert.equal(getSegmentVisualState(1, s), 'upcoming');
});

test('togglePlayback starts seeking from 0ms, pauses in-place without bumping epoch, and resumes smoothly', () => {
  let s = createInitialPlaybackState();

  // Start playing at t=1000
  s = togglePlayback(s, TOTAL, 1000, DURATION);
  assert.equal(s.isPlaying, true);
  assert.equal(s.isSeekActive, true);
  assert.equal(s.barOriginMs, 0);
  assert.equal(getSegmentVisualState(0, s), 'seeking');
  const startEpoch = s.epoch;

  // Check live elapsed at t=3200 (2200ms elapsed)
  assert.equal(getLiveElapsedMs(s, 3200, DURATION), 2200);
  assert.equal(getRemainingMs(s, 3200, DURATION), 4300);

  // Pause at t=3200 -> keeps epoch & barOriginMs intact so CSS animation pauses in-place
  s = togglePlayback(s, TOTAL, 3200, DURATION);
  assert.equal(s.isPlaying, false);
  assert.equal(s.isSeekActive, true);
  assert.equal(s.elapsedMs, 2200);
  assert.equal(s.barOriginMs, 0);
  assert.equal(s.epoch, startEpoch);
  assert.equal(getSegmentVisualState(0, s), 'seeking');

  // Resume at t=8000 -> continues with remaining 4300ms without resetting bar
  s = togglePlayback(s, TOTAL, 8000, DURATION);
  assert.equal(s.isPlaying, true);
  assert.equal(s.epoch, startEpoch);
  assert.equal(getRemainingMs(s, 8000, DURATION), 4300);
  assert.equal(getRemainingMs(s, 9000, DURATION), 3300);
});

test('advancing slide resets seekbar to 0ms and settles cleanly after final slide', () => {
  let s = createInitialPlaybackState();
  s = togglePlayback(s, TOTAL, 1000, DURATION);

  // Advance from slide 0 -> 1
  s = advanceAutoSlide(s, TOTAL, 7500);
  assert.equal(s.slideIndex, 1);
  assert.equal(s.isPlaying, true);
  assert.equal(s.elapsedMs, 0);
  assert.equal(s.barOriginMs, 0);
  assert.equal(getSegmentVisualState(0, s), 'completed');
  assert.equal(getSegmentVisualState(1, s), 'seeking');
  assert.equal(getSegmentVisualState(2, s), 'upcoming');

  // Jump to final slide while playing, then finish it
  s = goToSlide(s, TOTAL - 1, TOTAL, 8000);
  assert.equal(s.slideIndex, TOTAL - 1);
  assert.equal(s.isPlaying, true);
  assert.equal(s.isSeekActive, true);

  s = advanceAutoSlide(s, TOTAL, 14500);
  assert.equal(s.slideIndex, TOTAL - 1);
  assert.equal(s.isPlaying, false);
  assert.equal(s.isSeekActive, false);
  assert.equal(getSegmentVisualState(TOTAL - 1, s), 'active-static');
});

test('starting playback from the final slide restarts from slide 0', () => {
  let s = createInitialPlaybackState();
  s = goToSlide(s, TOTAL - 1, TOTAL, 1000);
  assert.equal(s.slideIndex, TOTAL - 1);
  assert.equal(s.isPlaying, false);

  s = togglePlayback(s, TOTAL, 2000, DURATION);
  assert.equal(s.slideIndex, 0);
  assert.equal(s.isPlaying, true);
  assert.equal(s.isSeekActive, true);
  assert.equal(s.elapsedMs, 0);
});

test('syncSeekForMount snapshots live elapsed time into barOriginMs for fullscreen handoff', () => {
  let s = createInitialPlaybackState();
  s = togglePlayback(s, TOTAL, 1000, DURATION);
  const synced = syncSeekForMount(s, 3600, DURATION);

  assert.equal(synced.elapsedMs, 2600);
  assert.equal(synced.barOriginMs, 2600);
  assert.equal(synced.runStartedAt, 3600);
  assert.equal(synced.epoch, s.epoch + 1);
  assert.equal(getRemainingMs(synced, 3600, DURATION), 3900);
});

test('goToSlide with stopPlayback and resetPlayback clear seek state', () => {
  let s = togglePlayback(createInitialPlaybackState(), TOTAL, 1000, DURATION);
  s = goToSlide(s, 3, TOTAL, 2000, { stopPlayback: true });
  assert.equal(s.slideIndex, 3);
  assert.equal(s.isPlaying, false);
  assert.equal(s.isSeekActive, false);
  assert.equal(getSegmentVisualState(3, s), 'active-static');

  s = togglePlayback(s, TOTAL, 3000, DURATION);
  s = resetPlayback(s);
  assert.equal(s.slideIndex, 0);
  assert.equal(s.isPlaying, false);
  assert.equal(s.isSeekActive, false);
});
