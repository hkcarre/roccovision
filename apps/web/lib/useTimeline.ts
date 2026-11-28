'use client';

import { useEffect, useRef, useState } from 'react';
import { SCENES, sceneAt, totalDurationMs } from '@roccovision/timeline';
import type { SceneDefinition } from '@roccovision/timeline';

export type TimelineState = {
  ms: number;
  scene: SceneDefinition;
  localMs: number;
  /** Progress through the current scene, 0..1. */
  progress: number;
  /** Progress through the whole timeline, 0..1. */
  globalProgress: number;
  playing: boolean;
};

export const TOTAL_MS = totalDurationMs();

export type TimelineControls = {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (ms: number) => void;
  seekScene: (sceneId: string) => void;
  restart: () => void;
};

/**
 * Deterministic frame hook used by `window.__roccoRender`.
 *
 * The video pipeline drives the exact same React tree as the website: it sets
 * a fixed timestamp on the window and the hook reports that instead of wall
 * clock time. That is what guarantees the film and the site cannot drift.
 */
declare global {
  interface Window {
    __roccoRender?: { ms: number; ready?: boolean };
  }
}

function deterministicMs(): number | null {
  if (typeof window === 'undefined') return null;
  const r = window.__roccoRender;
  return r && Number.isFinite(r.ms) ? r.ms : null;
}

/**
 * Drives the cinematic clock.
 *
 * - In deterministic mode (`window.__roccoRender`) the clock is read from the
 *   window on every animation frame, so headless capture is reproducible.
 * - Otherwise it advances with `performance.now()` deltas, which keeps it
 *   stable when the tab is backgrounded or the frame rate dips.
 */
export function useTimeline(autoplay = false) {
  const [state, setState] = useState<TimelineState>(() => {
    const { scene, localMs, progress } = sceneAt(0);
    return { ms: 0, scene, localMs, progress, globalProgress: 0, playing: autoplay };
  });

  const playingRef = useRef(autoplay);
  const msRef = useRef(0);
  const lastRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = (now: number) => {
      const fixed = deterministicMs();

      if (fixed !== null) {
        msRef.current = fixed;
      } else if (playingRef.current) {
        const last = lastRef.current ?? now;
        /*
         * Clamp only a pathological frame, not an ordinary slow one.
         *
         * This used to clamp at 100 ms, which made the clock LOSSY: every
         * frame slower than 10 fps - a WebGL warm-up, a texture upload, a GC
         * pause - silently discarded the real time beyond 100 ms and never got
         * it back. Measured over one 54 s run on software rendering: the
         * timeline finished 1.97 s behind the wall clock, drifting one way the
         * whole time because the loss can only accumulate.
         *
         * That is what fed the narration element a drift it could never
         * satisfy. Advancing by the real elapsed time is simply correct: if a
         * visible frame took 400 ms, 400 ms of the film has happened.
         *
         * The case the old clamp was actually defending against is a
         * backgrounded tab, where rAF stops and resumes with an enormous gap.
         * That is handled properly below, by dropping the reference point on
         * `visibilitychange` so the gap is never counted at all. What remains
         * here is a backstop for a single catastrophic stall.
         */
        const delta = Math.min(now - last, 1000);
        msRef.current = Math.min(msRef.current + delta, TOTAL_MS);
        if (msRef.current >= TOTAL_MS) playingRef.current = false;
      }
      lastRef.current = now;

      const ms = msRef.current;
      const { scene, localMs, progress } = sceneAt(ms);
      setState((prev) =>
        prev.ms === ms && prev.playing === playingRef.current
          ? prev
          : { ms, scene, localMs, progress, globalProgress: ms / TOTAL_MS, playing: playingRef.current },
      );

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    /*
     * Hiding the tab stops rAF. Dropping the reference point means the first
     * frame after it comes back measures a delta of zero instead of however
     * long the viewer was away, so the film holds its position rather than
     * jumping forward - which is what the old 100 ms clamp was for, done in
     * the one place where the gap is real rather than on every slow frame.
     */
    const onVisibility = () => {
      lastRef.current = null;
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const controlsRef = useRef<TimelineControls | null>(null);
  if (controlsRef.current === null) {
    const play = () => {
      if (msRef.current >= TOTAL_MS) msRef.current = 0;
      playingRef.current = true;
      lastRef.current = null;
    };
    const pause = () => {
      playingRef.current = false;
    };
    const seek = (ms: number) => {
      msRef.current = Math.max(0, Math.min(ms, TOTAL_MS));
      lastRef.current = null;
    };
    controlsRef.current = {
      play,
      pause,
      seek,
      toggle: () => (playingRef.current ? pause() : play()),
      seekScene: (sceneId: string) => {
        let acc = 0;
        for (const s of SCENES) {
          if (s.id === sceneId) {
            seek(acc);
            return;
          }
          acc += s.durationMs;
        }
      },
      restart: () => {
        msRef.current = 0;
        lastRef.current = null;
        playingRef.current = true;
      },
    };
  }

  return { ...state, controls: controlsRef.current };
}
