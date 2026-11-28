import { NARRATION_TIMING } from '@roccovision/timeline';

/**
 * Deciding when it is safe to seek the narration element.
 *
 * This exists because of a livelock that made the site silent on slow
 * hardware. `NarrationTrack` corrected audio drift on every animation frame
 * with no guard on the element's state. Three facts combine badly:
 *
 *   1. An element that is mid-seek reports `currentTime === 0`.
 *   2. Writing `currentTime` on a seeking element ABORTS the seek in flight
 *      and queues a new one.
 *   3. The effect ran ~60 times a second.
 *
 * So: a slow frame pushed drift past the threshold, the correction fired, the
 * element began seeking, the next frame read 0, measured a drift of however
 * many seconds the film was in, corrected again, and killed the seek that was
 * about to complete. Forever. Measured in Chrome against the real export with
 * software rendering: 301 seeks, `seeking` true throughout, playhead pinned at
 * 0.000 s for 24 s, buffering stuck at 3.73 s. Not a word of narration and not
 * a note of music. With the repeat seeks swallowed, the identical build
 * reached 30.09 s and buffered the whole file.
 *
 * The logic is pure and lives here, apart from the component, so the failure
 * can be tested without a browser - the browser is what made it invisible.
 */

export const SYNC = {
  /** Drift we simply accept. Below this, correcting costs more than it buys. */
  deadZoneS: 0.25,
  /**
   * Drift that overrides everything short of the livelock guards, including
   * being mid-sentence. A second out of step with the picture is worse than a
   * clipped syllable; this is the back-from-a-background-tab case.
   */
  panicS: 1.2,
  /** Minimum wall-clock gap between two corrections. */
  cooldownMs: 700,
  /**
   * A timeline move larger than this is a scrub or a scene jump, not drift.
   * One slow frame is ~100-300 ms, so the threshold sits above that.
   */
  jumpMs: 400,
  /** Padding around a spoken line, so a correction cannot clip its edges. */
  speechPadMs: 120,
} as const;

export type SyncInput = {
  /** Timeline position this frame, ms. */
  ms: number;
  /** Timeline position last frame, ms. */
  prevMs: number;
  /** `HTMLMediaElement.currentTime`, seconds. */
  audioS: number;
  /** `HTMLMediaElement.seeking`. */
  seeking: boolean;
  /** `HTMLMediaElement.readyState`. */
  readyState: number;
  playing: boolean;
  /** `performance.now()` at the last correction we issued, or null. */
  lastCorrectionAt: number | null;
  /** `performance.now()`. */
  now: number;
};

/** Is the narrator mid-line at `ms`? Padded, so edges are protected too. */
export function isSpeaking(ms: number): boolean {
  const pad = SYNC.speechPadMs;
  return NARRATION_TIMING.some((n) => ms >= n.startMs - pad && ms <= n.endMs + pad);
}

/**
 * The target `currentTime` in seconds, or null to leave the element alone.
 *
 * Order matters: the two livelock guards come first and admit no exceptions,
 * because any exception reopens the bug.
 */
export function decideSeek(s: SyncInput): number | null {
  // Guard 1. A seek is in flight. Writing now aborts it, and doing that every
  // frame is exactly how the element ends up never playing at all.
  if (s.seeking) return null;

  // Guard 2. Below HAVE_METADATA the element has no timeline to seek within
  // and reports 0, which reads as unbounded drift. Let it load.
  if (s.readyState < 1 /* HAVE_METADATA */) return null;

  const target = s.ms / 1000;

  // A scrub: the viewer moved the playhead, so the audio follows immediately -
  // mid-line, mid-cooldown, regardless. They asked for it.
  if (Math.abs(s.ms - s.prevMs) > SYNC.jumpMs) return target;

  // Transport (play/pause/unmute) owns positioning while stopped.
  if (!s.playing) return null;

  const drift = Math.abs(s.audioS - target);
  if (drift <= SYNC.deadZoneS) return null;

  // Rate limit. Even if every other guard somehow passed, the element can
  // never receive more than one write per cooldown.
  if (s.lastCorrectionAt !== null && s.now - s.lastCorrectionAt < SYNC.cooldownMs) return null;

  if (drift > SYNC.panicS) return target;

  // Otherwise: never interrupt a spoken line. The picture absorbs the drift,
  // which nobody can see; a seek inside a word is something everybody hears.
  if (isSpeaking(s.ms)) return null;

  return target;
}
