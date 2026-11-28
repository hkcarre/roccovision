'use client';

import type { Observation } from '@roccovision/vision';

/**
 * Draws the tracked box for a single observation.
 *
 * The box is positioned in normalised image space so it stays correct at any
 * viewport size, and it is drawn inside the letterboxed video area rather than
 * across the whole stage - otherwise the annotation would point at nothing.
 */
export default function ObservationOverlay({ observation }: { observation: Observation }) {
  const bbox = observation.bbox;
  if (!bbox) return null;

  const [x, y, w, h] = bbox;
  const accent = '#f2a71b';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      {/* Matches the 9:16 contain-fit of the source footage. */}
      <div
        style={{
          position: 'relative',
          aspectRatio: '576 / 1024',
          height: '100%',
          maxWidth: '100%',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${x * 100}%`,
            top: `${y * 100}%`,
            width: `${w * 100}%`,
            height: `${h * 100}%`,
            border: `3px solid ${accent}`,
            borderRadius: 0,
            
            transition: 'all 520ms cubic-bezier(0.16,1,0.3,1)',
          }}
        >
          {/* Corner ticks */}
          {(
            [
              { top: -1, left: -1, borderWidth: '2px 0 0 2px' },
              { top: -1, right: -1, borderWidth: '2px 2px 0 0' },
              { bottom: -1, left: -1, borderWidth: '0 0 2px 2px' },
              { bottom: -1, right: -1, borderWidth: '0 2px 2px 0' },
            ] as React.CSSProperties[]
          ).map((pos, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                width: 9,
                height: 9,
                borderStyle: 'solid',
                borderColor: accent,
                ...pos,
              }}
            />
          ))}

          {/* Leader line and label */}
          <div
            className="tag"
            style={{
              position: 'absolute',
              left: '100%',
              top: 0,
              marginLeft: 8,
              whiteSpace: 'nowrap',
              fontSize: 9,
              letterSpacing: '0.16em',
              color: accent,
              background: '#14110d',
              padding: '3px 6px',
              borderRadius: 0,
              border: `2px solid ${accent}`,
            }}
          >
            {observation.kind.replace(/_/g, ' ').toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}
