'use client';

import type { HudMode } from '../rocco/RoccoVisionHUD';

const MODES: { id: HudMode; label: string; hint: string }[] = [
  { id: 'comedy', label: 'Comedy', hint: 'Fictional mission narration' },
  { id: 'explorer', label: 'Explorer', hint: 'Geography and coordinates' },
  { id: 'learn', label: 'Learn', hint: 'What the footage does and does not show' },
];

/**
 * Three hard-edged segments sharing one border, like a stamped selector plate.
 * No pill, no rounded track, no sliding indicator.
 */
export default function ModeSelector({
  mode,
  onChange,
  compact = false,
}: {
  mode: HudMode;
  onChange: (m: HudMode) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Viewing mode"
      style={{
        display: 'inline-flex',
        border: 'var(--rule-med) solid var(--os)',
        background: 'var(--blau-nit)',
      }}
    >
      {MODES.map((m, i) => {
        const selected = m.id === mode;
        return (
          <button
            key={m.id}
            role="radio"
            aria-checked={selected}
            title={m.hint}
            onClick={() => onChange(m.id)}
            className="tag"
            style={{
              padding: compact ? '8px 11px' : '10px 16px',
              fontSize: compact ? 12 : 14,
              fontWeight: 700,
              border: 'none',
              borderLeft: i === 0 ? 'none' : '2px solid var(--os)',
              cursor: 'pointer',
              background: selected ? 'var(--groc)' : 'transparent',
              color: selected ? 'var(--tinta)' : 'var(--os)',
              transition: 'background-color 140ms var(--ease), color 140ms var(--ease)',
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
