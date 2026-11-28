'use client';

import { useEffect, useState } from 'react';

/** True when the visitor has asked the OS to reduce motion. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return reduced;
}

/**
 * Feature-detects WebGL once, on the client.
 *
 * Returns `null` while unknown so the UI can hold its layout instead of
 * flashing a fallback and then replacing it (which would cost CLS).
 */
export function useWebGLSupport(): boolean | null {
  const [supported, setSupported] = useState<boolean | null>(null);

  useEffect(() => {
    let ok = false;
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      ok = Boolean(gl);
      // Release the context immediately; we only needed the probe.
      const lose = (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context');
      lose?.loseContext();
    } catch {
      ok = false;
    }
    setSupported(ok);
  }, []);

  return supported;
}

/** Coarse pointer / small viewport, used to lower the GPU budget. */
export function useIsCompact(): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px), (pointer: coarse)');
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return compact;
}

/** Announce a message to screen readers via a polite live region. */
export function announce(message: string): void {
  if (typeof document === 'undefined') return;
  let region = document.getElementById('rv-live-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'rv-live-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.className = 'sr-only';
    document.body.appendChild(region);
  }
  // Clearing first forces assistive tech to re-read identical messages.
  region.textContent = '';
  window.setTimeout(() => {
    region!.textContent = message;
  }, 50);
}
