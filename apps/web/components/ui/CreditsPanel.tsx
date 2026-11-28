'use client';

import { useMemo, useState } from 'react';
import { CREDITS, type CreditCategory, type CreditEntry } from '@roccovision/credits';

const GROUPS: { id: CreditCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: '3d', label: '3D' },
  { id: 'geospatial', label: 'Geospatial' },
  { id: 'map-tiles', label: 'Tiles' },
  { id: 'data', label: 'Data' },
  { id: 'imagery', label: 'Imagery' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'audio', label: 'Audio' },
  { id: 'framework', label: 'Framework' },
];

/**
 * "Built with open source" - the real registry, rendered.
 *
 * Nothing here is decorative: every row is an actual dependency or data source
 * used in the shipped build, with the licence recorded on the verification
 * date. If a technology was evaluated and dropped, it is not listed.
 */
export default function CreditsPanel() {
  const [filter, setFilter] = useState<CreditCategory | 'all'>('all');

  const entries = useMemo(
    () =>
      filter === 'all'
        ? CREDITS.entries
        : CREDITS.entries.filter((e) => e.category === filter),
    [filter],
  );

  const available = useMemo(
    () => new Set(CREDITS.entries.map((e) => e.category as string)),
    [],
  );

  return (
    <section
      id="credits"
      aria-labelledby="credits-heading"
      style={{ padding: '96px 0 120px' }}
    >
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '0 var(--gutter)' }}>
        <div className="tag">Provenance</div>
        <h2
          id="credits-heading"
          style={{
            fontSize: 'clamp(30px, 4.6vw, 56px)',
            margin: '12px 0 14px',
            letterSpacing: '-0.03em',
            lineHeight: 1.04,
          }}
        >
          Built with open source
        </h2>
        <p style={{ color: 'var(--tinta)', maxWidth: 680, lineHeight: 1.6, margin: '0 0 8px' }}>
          Every dependency and data source actually used in this build, with the licence recorded
          on {CREDITS.verifiedOn}. No paid API, no commercial satellite imagery, no licensed music.
        </p>
        <p style={{ color: '#5b5347', maxWidth: 680, lineHeight: 1.6, fontSize: 13 }}>
          {CREDITS.note}
        </p>

        <div
          role="tablist"
          aria-label="Filter credits by category"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '28px 0 22px' }}
        >
          {GROUPS.filter((g) => g.id === 'all' || available.has(g.id)).map((g) => (
            <button
              key={g.id}
              role="tab"
              aria-selected={filter === g.id}
              onClick={() => setFilter(g.id)}
              style={{
                padding: '7px 14px',
                fontSize: 12,
                fontWeight: 600,
                fontFamily: 'var(--font-tag)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                borderRadius: 0,
                cursor: 'pointer',
                border: '1px solid',
                borderColor: filter === g.id ? 'var(--vermell)' : 'var(--tinta)',
                background: filter === g.id ? 'rgba(63,210,199,.14)' : 'transparent',
                color: filter === g.id ? 'var(--vermell)' : '#5b5347',
              }}
            >
              {g.label}
            </button>
          ))}
        </div>

        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))',
          }}
        >
          {entries.map((e, i) => (
            <CreditCard key={e.id} entry={e} wide={i === 0} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function CreditCard({ entry, wide = false }: { entry: CreditEntry; wide?: boolean }) {
  const isLink = entry.url.startsWith('http');

  return (
    <li
      className="block"
      style={{
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        // The lead entry spans two tracks so the grid breaks rather than
        // reading as a wall of identical cards.
        gridColumn: wide ? 'span 2' : undefined,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
        <h3 className="poster" style={{ margin: 0, fontSize: wide ? 30 : 21 }}>
          {isLink ? (
            <a href={entry.url} target="_blank" rel="noopener noreferrer">
              {entry.name}
            </a>
          ) : (
            entry.name
          )}
        </h3>
        <span
          className="tag"
          style={{ fontSize: 9, color: 'var(--vermell)', letterSpacing: '0.16em', whiteSpace: 'nowrap' }}
        >
          {entry.category.toUpperCase()}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--tinta)' }}>
        {entry.usage}
      </p>

      <dl
        className="tag"
        style={{
          margin: '2px 0 0',
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          gap: '3px 10px',
          fontSize: 10,
          color: '#5b5347',
        }}
      >
        <dt>VER</dt>
        <dd style={{ margin: 0 }}>{entry.version}</dd>
        <dt>LIC</dt>
        <dd style={{ margin: 0, color: 'var(--vermell)' }}>{entry.license}</dd>
      </dl>

      {entry.notes && (
        <p
          style={{
            margin: '4px 0 0',
            fontSize: 11.5,
            lineHeight: 1.5,
            color: '#5b5347',
            borderTop: '2px solid var(--tinta)',
            paddingTop: 8,
          }}
        >
          {entry.notes}
        </p>
      )}
    </li>
  );
}
