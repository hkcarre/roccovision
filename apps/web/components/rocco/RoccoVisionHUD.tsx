'use client';

import { useMemo } from 'react';
import { ROCCO_OBSERVATIONS, observationsAt, comedyAt } from '@roccovision/vision';
import type { Observation } from '@roccovision/vision';
import ObservationOverlay from './ObservationOverlay';

export type HudMode = 'comedy' | 'explorer' | 'learn';

/**
 * The RoccoVision analysis layer.
 *
 * Every card on screen is tied to a real timestamp in the source footage and
 * to the frame that supports it. In Comedy mode the fictional line is shown
 * with the real observation underneath it, explicitly labelled, so the joke
 * never gets mistaken for an analysis result.
 *
 * Visually it follows the poster system: flat ochre and bone blocks, hard
 * edges, condensed labels. No glass, no glow, no neon reticles.
 */
export default function RoccoVisionHUD({
  /** Playhead in the source footage, in seconds. */
  time,
  mode,
  intensity = 1,
  compact = false,
}: {
  time: number;
  mode: HudMode;
  intensity?: number;
  compact?: boolean;
}) {
  const active = useMemo(() => observationsAt(time, 2.4), [time]);
  const joke = useMemo(() => comedyAt(time, 2.4), [time]);
  const primary: Observation | undefined = active[0];

  const sweep = (time % 3) / 3;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        opacity: intensity,
        transition: 'opacity 420ms var(--ease)',
      }}
    >
      {/* A single ochre rule sweeping the frame: one idea, not a sci-fi grid. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${sweep * 100}%`,
          height: 3,
          background: 'var(--groc)',
          opacity: 0.85,
        }}
      />

      {primary?.bbox && <ObservationOverlay observation={primary} />}

      {/* Telemetry bar, flat across the top */}
      <div
        className="tag"
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 14px)',
          left: 14,
          right: 14,
          display: 'flex',
          justifyContent: 'space-between',
          gap: 10,
          fontSize: 'clamp(11px, 1.5vmin, 15px)',
          fontWeight: 700,
          color: 'var(--tinta)',
          background: 'var(--groc)',
          padding: '5px 10px',
        }}
      >
        <span>RoccoVision</span>
        <span>T+{time.toFixed(2)}s</span>
        <span>{active.length} tracked</span>
      </div>

      {/* Cards */}
      <div
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: compact ? 150 : 178,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {mode === 'comedy' && joke && (
          <Card
            tone="fiction"
            tag="Mission log / fiction"
            title={joke.line}
            body={
              ROCCO_OBSERVATIONS.observations.find((o) => o.id === joke.groundedIn)?.description ??
              ''
            }
            bodyLabel="Grounded in"
          />
        )}

        {mode !== 'comedy' &&
          active.slice(0, compact ? 1 : 2).map((o) => (
            <Card
              key={o.id}
              tone="fact"
              tag={`${o.kind.replace(/_/g, ' ')} · T+${o.timestamp.toFixed(1)}s`}
              title={o.description}
              body={`Reviewer confidence ${(o.confidence * 100).toFixed(0)}% — an ordering aid, not a calibrated probability.`}
            />
          ))}
      </div>
    </div>
  );
}

function Card({
  tone,
  tag,
  title,
  body,
  bodyLabel,
}: {
  tone: 'fiction' | 'fact';
  tag: string;
  title: string;
  body?: string;
  bodyLabel?: string;
}) {
  const fiction = tone === 'fiction';
  return (
    <div
      style={{
        maxWidth: 'min(94%, 760px)',
        background: 'var(--os)',
        color: 'var(--tinta)',
        border: 'var(--rule-med) solid var(--tinta)',
      }}
    >
      <div
        className="tag"
        style={{
          fontSize: 'clamp(11px, 1.4vmin, 14px)',
          fontWeight: 700,
          padding: '4px 10px',
          background: fiction ? 'var(--vermell)' : 'var(--mar)',
          color: 'var(--os)',
        }}
      >
        {tag}
      </div>
      <div style={{ padding: 'clamp(9px, 1.5vmin, 15px) clamp(10px, 1.8vmin, 16px)' }}>
        <p
          style={{
            margin: 0,
            fontSize: 'clamp(14px, 2.3vmin, 24px)',
            fontWeight: 600,
            lineHeight: 1.26,
          }}
        >
          {title}
        </p>
        {body && (
          <p
            style={{
              margin: '7px 0 0',
              fontSize: 'clamp(11px, 1.7vmin, 17px)',
              lineHeight: 1.4,
              color: '#4a4338',
            }}
          >
            {bodyLabel && <strong style={{ color: 'var(--tinta)' }}>{bodyLabel}: </strong>}
            {body}
          </p>
        )}
      </div>
    </div>
  );
}
