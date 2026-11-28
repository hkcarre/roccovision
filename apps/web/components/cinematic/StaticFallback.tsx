'use client';

import { BADALONA_PUBLIC, formatLatLon } from '@roccovision/geospatial';

/**
 * Designed fallbacks, not error states.
 *
 * Shown when WebGL is unavailable, and underneath the vector map while tiles
 * load (permanently if the tile service is unreachable). A visitor on a
 * locked-down browser gets something composed and intentional rather than a
 * blank rectangle.
 *
 * Both variants are flat CSS in the poster palette — no gradients, no blur —
 * so they cost nothing and cannot themselves fail.
 */
export default function StaticFallback({ variant }: { variant: 'globe' | 'streets' }) {
  if (variant === 'globe') {
    return (
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--blau-nit)',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
        }}
      >
        {/* Flat disc with a hard terminator — a poster sun, not a render. */}
        <div
          style={{
            position: 'relative',
            width: '72%',
            aspectRatio: '1',
            borderRadius: '50%',
            background: 'var(--blau)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'var(--blau-nit)',
              clipPath: 'polygon(62% 0, 100% 0, 100% 100%, 46% 100%)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: '54%',
              top: '34%',
              width: '12%',
              aspectRatio: '1',
              borderRadius: '50%',
              background: 'var(--groc)',
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        background: 'var(--blau-nit)',
        overflow: 'hidden',
      }}
    >
      {/* Block grid at two scales: reads as a city, not as graph paper. */}
      <div
        style={{
          position: 'absolute',
          inset: '-30%',
          transform: 'rotate(-27deg)',
          backgroundImage:
            'linear-gradient(to right, rgba(242,235,220,.34) 2px, transparent 2px), linear-gradient(to bottom, rgba(242,235,220,.34) 2px, transparent 2px), linear-gradient(to right, rgba(242,235,220,.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(242,235,220,.16) 1px, transparent 1px)',
          backgroundSize: '116px 184px, 116px 184px, 29px 46px, 29px 46px',
          maskImage: 'radial-gradient(ellipse at 50% 55%, black 34%, transparent 86%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 55%, black 34%, transparent 86%)',
        }}
      />
      {/* Coastline as one flat diagonal. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--mar)',
          clipPath: 'polygon(100% 0, 100% 100%, 58% 100%)',
          opacity: 0.55,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '52%',
          transform: 'translate(-50%,-50%)',
          width: 64,
          height: 64,
          borderRadius: '50%',
          border: '4px solid var(--groc)',
        }}
      />
      <div
        className="tag"
        style={{
          position: 'absolute',
          left: '50%',
          top: 'calc(52% + 52px)',
          transform: 'translateX(-50%)',
          fontSize: 13,
          fontWeight: 700,
          color: 'var(--tinta)',
          background: 'var(--groc)',
          padding: '4px 9px',
          whiteSpace: 'nowrap',
        }}
      >
        {formatLatLon(BADALONA_PUBLIC)}
      </div>
    </div>
  );
}
