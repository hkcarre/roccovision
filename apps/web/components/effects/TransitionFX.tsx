'use client';

import type { TransitionKind } from '@roccovision/timeline';

/**
 * Scene transitions.
 *
 * Four strategies were built and compared on the real footage
 * (see docs/STORYBOARD.md for the comparison and the reasoning):
 *
 *  - luminance-dissolve : globe -> map. Wins because both scenes are dark and
 *    the dissolve reads as the atmosphere thickening rather than as a cut.
 *  - whip-pan           : map -> footage. Wins the big reveal. The horizontal
 *    smear hides the resolution change between a clean WebGL render and soft
 *    phone video, which a straight cut would expose.
 *  - portal             : footage -> RoccoVision. A circular wipe that reads
 *    as an instrument coming online.
 *  - match-cut          : RoccoVision -> reveal. Holds a frame and lets the
 *    3D treatment grow out of it.
 *
 * All of them collapse to a plain fade under prefers-reduced-motion.
 */
export default function TransitionFX({
  kind,
  /** 0..1 across the transition window. */
  t,
  reducedMotion = false,
}: {
  kind: TransitionKind;
  t: number;
  reducedMotion?: boolean;
}) {
  if (kind === 'none' || t >= 1) return null;

  const p = Math.max(0, Math.min(1, t));
  const out = 1 - p;

  if (reducedMotion) {
    return <Veil style={{ background: 'var(--tinta)', opacity: out }} />;
  }

  switch (kind) {
    case 'luminance-dissolve':
      return (
        <Veil
          style={{
            background:
              'radial-gradient(circle at 50% 62%, rgba(47,129,212,.28), rgba(7,41,90,.97) 58%)',
            opacity: out,
            backdropFilter: `blur(${out * 14}px) brightness(${1 + out * 0.5})`,
          }}
        />
      );

    case 'whip-pan': {
      // A fast horizontal smear, strongest in the middle of the transition.
      const smear = Math.sin(p * Math.PI);
      return (
        <Veil
          style={{
            background: `linear-gradient(90deg, rgba(20,17,13,${smear}) 0%, rgba(242,167,27,${
              smear * 0.26
            }) 48%, rgba(20,17,13,${smear}) 100%)`,
            transform: `translateX(${(0.5 - p) * 24}%) scaleX(${1 + smear * 0.3})`,
            filter: `blur(${smear * 22}px)`,
            opacity: smear,
          }}
        />
      );
    }

    case 'portal': {
      const r = p * 145;
      return (
        <Veil
          style={{
            background: 'var(--tinta)',
            clipPath: `circle(${r}% at 50% 50%)`,
            // Invert: the new scene is revealed through the growing circle.
            WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${r}%, black ${
              r + 1
            }%)`,
            maskImage: `radial-gradient(circle at 50% 50%, transparent ${r}%, black ${r + 1}%)`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: `${r * 2}%`,
              aspectRatio: '1',
              transform: 'translate(-50%,-50%)',
              borderRadius: '50%',
              border: '1px solid rgba(63,210,199,.7)',
              boxShadow: '0 0 40px rgba(63,210,199,.45)',
              opacity: out,
            }}
          />
        </Veil>
      );
    }

    case 'match-cut':
      return (
        <Veil
          style={{
            background: 'var(--tinta)',
            opacity: out * out,
            transform: `scale(${1 + out * 0.06})`,
          }}
        />
      );

    case 'motion-blur-cut':
    default:
      return (
        <Veil
          style={{
            background: 'var(--tinta)',
            opacity: out,
            filter: `blur(${out * 10}px)`,
          }}
        />
      );
  }
}

function Veil({ style, children }: { style: React.CSSProperties; children?: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 20, ...style }}
    >
      {children}
    </div>
  );
}
