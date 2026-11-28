'use client';

import { useEffect, useRef } from 'react';

/**
 * Flight particles for the reveal scene.
 *
 * Drawn on a 2D canvas rather than a second WebGL context: the globe already
 * owns a GPU context and running two heavy canvases at once was measurably
 * worse on the mid-range laptop this was built on. A 2D canvas costs almost
 * nothing and the effect is subtle by design.
 *
 * The PRNG is seeded, so a captured frame is identical on every render pass.
 */
export default function ParticleField({
  active,
  reducedMotion = false,
  density = 70,
  time,
}: {
  active: boolean;
  reducedMotion?: boolean;
  density?: number;
  /** Deterministic clock in seconds. When supplied the field is a pure
   * function of time, so a captured frame is identical on every render. */
  time?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const timeRef = useRef<number | undefined>(time);
  timeRef.current = time;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let seed = 0x2545f491;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: density }, () => ({
      x: rand(),
      y: rand(),
      z: 0.25 + rand() * 0.75,
      speed: 0.02 + rand() * 0.07,
      size: 0.6 + rand() * 1.9,
      warm: rand() > 0.55,
    }));

    let last = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      const fixed = timeRef.current;
      let dt: number;
      if (fixed !== undefined) {
        // Deterministic: advance to exactly the requested time.
        dt = Math.max(0, Math.min(fixed - elapsed, 0.2));
        elapsed = fixed;
      } else {
        dt = reducedMotion ? 0 : Math.min((now - last) / 1000, 0.05);
        elapsed += dt;
      }
      last = now;

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      for (const p of particles) {
        p.y -= p.speed * p.z * dt;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = rand();
        }

        const px = p.x * W;
        const py = p.y * H;
        const r = p.size * p.z * dpr;
        const alpha = 0.1 + p.z * 0.4;

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = p.warm
          ? `rgba(242,167,27,${alpha})`
          : `rgba(242,235,220,${alpha * 0.85})`;
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
    };
  }, [active, reducedMotion, density]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
}
