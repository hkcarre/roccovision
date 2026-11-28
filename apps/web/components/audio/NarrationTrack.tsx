'use client';

import { useEffect, useRef } from 'react';
import { decideSeek } from '@/lib/audioSync';

/**
 * The narration and score, locked to the cinematic clock.
 *
 * This is the piece that was missing: the mixed audio only ever went into the
 * exported MP4, so the website itself was silent. The film and the site now
 * share one mix, generated from the same timeline.
 *
 * Sync strategy: the audio element is the follower, not the leader. The
 * timeline clock drives the picture and this nudges the audio back into step -
 * but only when nudging is safe. "Safe" turned out to be the whole problem.
 *
 * The previous version corrected drift on every animation frame with no guard
 * on the element's state, and on slow hardware that livelocked: a mid-seek
 * element reports currentTime 0, writing currentTime to a seeking element
 * aborts the seek in flight, and 60 writes a second meant no seek ever
 * completed. Measured in Chrome against the real static export with software
 * rendering: the playhead sat at 0.000 s for 24 s across 301 seeks and nothing
 * was audible at all. The decision now lives in `lib/audioSync.ts`, where it is
 * unit-tested without a browser - a browser is what hid this for three rounds.
 */
export default function NarrationTrack({
  /** Timeline position in milliseconds. */
  ms,
  playing,
  muted,
  /** Deterministic capture: the film gets its audio from FFmpeg, not here. */
  enabled = true,
}: {
  ms: number;
  playing: boolean;
  muted: boolean;
  enabled?: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const wasPlaying = useRef(false);
  const prevMs = useRef(ms);
  const lastCorrectionAt = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) {
      prevMs.current = ms;
      return;
    }

    const target = decideSeek({
      ms,
      prevMs: prevMs.current,
      audioS: el.currentTime,
      seeking: el.seeking,
      readyState: el.readyState,
      playing,
      lastCorrectionAt: lastCorrectionAt.current,
      now: performance.now(),
    });

    prevMs.current = ms;

    if (target !== null) {
      el.currentTime = target;
      lastCorrectionAt.current = performance.now();
    }
  }, [ms, playing, enabled]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    if (playing && !muted) {
      if (!wasPlaying.current) {
        el.currentTime = ms / 1000;
        lastCorrectionAt.current = performance.now();
        wasPlaying.current = true;
      }
      // Autoplay can still be refused; the UI always exposes a manual control.
      void el.play().catch(() => {});
    } else {
      el.pause();
      wasPlaying.current = false;
    }
    // `ms` deliberately excluded: this effect owns transport, not sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, muted, enabled]);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  if (!enabled) return null;

  return (
    <audio ref={ref} preload="auto" aria-hidden="true" tabIndex={-1}>
      {/*
        Two codecs, because one is not enough.

        AAC is patent-encumbered and therefore absent from open-source
        Chromium builds, including the one Playwright bundles and the ones
        several Linux distributions ship. With a lone .m4a source those
        visitors got MEDIA_ERR_SRC_NOT_SUPPORTED and heard nothing at all,
        while the file itself served perfectly - the failure looked like a
        broken player rather than a missing decoder.

        Order matters. Safari and iOS decode AAC but not Opus in WebM, so AAC
        goes first; Opus is royalty-free and covers everything that lacks AAC.
        The browser picks the first source it can actually play.
      */}
      <source src="/media/roccovision-mix.m4a" type="audio/mp4; codecs=mp4a.40.2" />
      <source src="/media/roccovision-mix.webm" type="audio/webm; codecs=opus" />
    </audio>
  );
}
