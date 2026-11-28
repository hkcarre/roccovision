'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { SCENES, totalDurationMs } from '@roccovision/timeline';
import { BADALONA_PUBLIC, DESCENT_KEYFRAMES, formatLatLon } from '@roccovision/geospatial';
import { ROCCO_OBSERVATIONS } from '@roccovision/vision';
import { requiredAttributions } from '@roccovision/credits';
import { useWebGLSupport, usePrefersReducedMotion, useIsCompact } from '@/lib/accessibility';
import { PHOTOS } from '@/lib/media';
import CreditsPanel from '@/components/ui/CreditsPanel';

const CinematicPlayer = dynamic(() => import('@/components/cinematic/CinematicPlayer'), {
  ssr: false,
});
const GlobeScene = dynamic(() => import('@/components/globe/GlobeScene'), { ssr: false });
const StaticFallback = dynamic(() => import('@/components/cinematic/StaticFallback'), {
  ssr: false,
});

export default function Home() {
  const [launched, setLaunched] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const webgl = useWebGLSupport();
  const reducedMotion = usePrefersReducedMotion();
  const compact = useIsCompact();

  useEffect(() => {
    if (launched || reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setSeconds((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [launched, reducedMotion]);

  const exit = useCallback(() => setLaunched(false), []);

  if (launched) return <CinematicPlayer autoplay onExit={exit} />;

  return (
    <>
      {/* ═══════════════ HERO: blue field, type left, plate right ═══════════════ */}
      <header
        className="on-blue grain"
        style={{
          position: 'relative',
          background: 'var(--blau)',
          color: 'var(--os)',
          overflow: 'hidden',
          borderBottom: 'var(--rule-thick) solid var(--tinta)',
        }}
      >
        {/* Diagonal field — a flat shape, not a gradient. */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'var(--blau-nit)',
            clipPath: compact
              ? 'polygon(0 72%, 100% 54%, 100% 100%, 0 100%)'
              : 'polygon(38% 0, 100% 0, 100% 100%, 8% 100%)',
          }}
        />

        <div
          style={{
            position: 'relative',
            maxWidth: 'var(--maxw)',
            margin: '0 auto',
            padding: compact ? '28px var(--gutter) 40px' : '34px var(--gutter) 56px',
            minHeight: compact ? 'auto' : '100dvh',
            display: 'grid',
            gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)',
            alignItems: 'center',
            gap: compact ? 30 : 44,
          }}
        >
          {/* ── Left: the poster type ── */}
          <main id="main" style={{ order: compact ? 2 : 1 }}>
            <div
              className="tag"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 12,
                fontSize: 13,
                marginBottom: compact ? 16 : 24,
              }}
            >
              <span
                style={{
                  background: 'var(--groc)',
                  color: 'var(--tinta)',
                  padding: '4px 10px',
                }}
              >
                Expedient 001
              </span>
              <span>Badalona · Catalunya</span>
            </div>

            {/*
              Each line is a block span with a real space between them, rather
              than <br />. `<br />` produced a textContent of "One smalldog.",
              which is exactly what a screen reader reads out — the line breaks
              are a visual concern and must not eat the word boundaries.
            */}
            <h1
              className="poster"
              style={{ fontSize: compact ? 'clamp(54px, 15vw, 96px)' : 'clamp(74px, 7.6vw, 132px)' }}
            >
              <span style={{ display: 'block' }}>One small</span>{' '}
              <span style={{ display: 'block' }}>dog.</span>{' '}
              <span style={{ display: 'block', color: 'var(--groc)' }}>One giant</span>{' '}
              <span style={{ display: 'block', color: 'var(--groc)' }}>world.</span>
            </h1>

            {/* Catalan sub-line, set as a graphic rule rather than a subhead. */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                margin: compact ? '20px 0 0' : '28px 0 0',
              }}
            >
              <span
                aria-hidden="true"
                style={{ height: 'var(--rule-med)', width: 54, background: 'var(--vermell)', flex: '0 0 auto' }}
              />
              <p className="tag" style={{ margin: 0, fontSize: 15, color: 'var(--os)' }}>
                Un gos petit. Un món enorme.
              </p>
            </div>

            <p
              style={{
                maxWidth: 440,
                margin: '22px 0 0',
                fontSize: compact ? 16 : 18,
                lineHeight: 1.45,
              }}
            >
              Fall eighteen thousand kilometres to a sunlit pavement in Badalona and meet Rocco,
              who takes his responsibilities extremely seriously.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 30 }}>
              <button className="btn btn-loud" onClick={() => setLaunched(true)}>
                Begin the mission
              </button>
              <a className="btn" href="#film" style={{ backgroundImage: 'none' }}>
                Scene list
              </a>
            </div>
          </main>

          {/* ── Right: the globe as a hard circular plate ── */}
          <div
            style={{
              order: compact ? 1 : 2,
              position: 'relative',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div
              className="plate"
              style={{
                width: compact ? 'min(74vw, 320px)' : 'min(38vw, 460px)',
                aspectRatio: '1',
                border: 'var(--rule-thick) solid var(--os)',
              }}
            >
              {webgl === false ? (
                <StaticFallback variant="globe" />
              ) : webgl === true ? (
                <GlobeScene
                  descent={null}
                  seconds={reducedMotion ? 12 : seconds}
                  showBeacon
                  quality={compact ? 'low' : 'high'}
                />
              ) : (
                <div style={{ position: 'absolute', inset: 0, background: 'var(--blau-nit)' }} />
              )}
            </div>

            {/* Coordinate tag, pinned off the plate's edge. */}
            <div
              className="tag"
              style={{
                position: 'absolute',
                bottom: compact ? -6 : 10,
                right: compact ? 0 : -8,
                background: 'var(--os)',
                color: 'var(--tinta)',
                border: 'var(--rule-med) solid var(--tinta)',
                padding: '7px 12px',
                fontSize: 13,
              }}
            >
              {formatLatLon(BADALONA_PUBLIC)}
            </div>
          </div>
        </div>
      </header>

      {/* ═══════════════ SCENE LIST: a numbered run-sheet, not cards ═══════════════ */}
      <section id="film" style={{ background: 'var(--os)' }}>
        <Wrap>
          <SectionHead
            index="01"
            kicker={`${(totalDurationMs() / 1000).toFixed(0)} seconds`}
            title="The run sheet"
          />
          <p style={{ maxWidth: 620, margin: '0 0 34px', fontSize: 18 }}>
            Website and film are driven by the same typed timeline, so the camera path, the
            narration and the caption timing are identical in both.
          </p>

          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {SCENES.map((s, i) => (
              <li
                key={s.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: compact ? '42px 1fr' : '74px minmax(0, 1fr) minmax(0, 1.3fr) 86px',
                  gap: compact ? 14 : 22,
                  alignItems: 'baseline',
                  padding: compact ? '18px 0' : '22px 0',
                  borderTop: i === 0 ? 'var(--rule-thick) solid var(--tinta)' : 'var(--rule-thin) solid var(--tinta)',
                }}
              >
                <span
                  className="poster"
                  style={{ fontSize: compact ? 30 : 46, color: 'var(--vermell)' }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="poster" style={{ fontSize: compact ? 22 : 30 }}>
                  {s.title}
                </h3>
                {!compact && (
                  <p style={{ margin: 0, fontSize: 17, lineHeight: 1.4 }}>
                    &ldquo;{s.narration}&rdquo;
                  </p>
                )}
                {!compact && (
                  <span className="tag" style={{ fontSize: 14, textAlign: 'right' }}>
                    {(s.durationMs / 1000).toFixed(0)}s
                    <br />
                    {s.renderer}
                  </span>
                )}
                {compact && (
                  <p
                    style={{ gridColumn: '2', margin: '6px 0 0', fontSize: 15, lineHeight: 1.4 }}
                  >
                    &ldquo;{s.narration}&rdquo;
                  </p>
                )}
              </li>
            ))}
          </ol>

          <div style={{ borderTop: 'var(--rule-thick) solid var(--tinta)', paddingTop: 30 }}>
            <button className="btn btn-loud" onClick={() => setLaunched(true)}>
              Play all six
            </button>
          </div>
        </Wrap>
      </section>

      {/* ═══════════════ ROCCO: asymmetric split on a red field ═══════════════ */}
      <section
        className="grain"
        style={{
          position: 'relative',
          background: 'var(--vermell)',
          color: 'var(--os)',
          borderTop: 'var(--rule-thick) solid var(--tinta)',
          borderBottom: 'var(--rule-thick) solid var(--tinta)',
        }}
      >
        <div
          style={{
            position: 'relative',
            maxWidth: 'var(--maxw)',
            margin: '0 auto',
            padding: compact ? '48px var(--gutter)' : '82px var(--gutter)',
            display: 'grid',
            gridTemplateColumns: compact ? '1fr' : 'minmax(0, 340px) minmax(0, 1fr)',
            gap: compact ? 30 : 56,
            alignItems: 'start',
          }}
        >
          <figure style={{ margin: 0, position: 'relative' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={PHOTOS.dossier.src}
              alt={PHOTOS.dossier.alt}
              width={1200}
              height={1600}
              loading="lazy"
              style={{
                width: '100%',
                height: 'auto',
                display: 'block',
                border: 'var(--rule-thick) solid var(--os)',
                filter: 'saturate(1.08) contrast(1.06)',
              }}
            />
            <figcaption
              className="tag"
              style={{
                position: 'absolute',
                bottom: -18,
                left: compact ? 12 : -18,
                background: 'var(--groc)',
                color: 'var(--tinta)',
                border: 'var(--rule-med) solid var(--tinta)',
                padding: '7px 12px',
                fontSize: 13,
              }}
            >
              Subject photograph
            </figcaption>
          </figure>

          <div>
            <p className="tag" style={{ margin: '0 0 10px', fontSize: 14 }}>
              Personnel file
            </p>
            <h2
              className="poster"
              style={{ fontSize: compact ? 'clamp(46px, 13vw, 76px)' : 'clamp(64px, 6.6vw, 110px)' }}
            >
              Rocco
            </h2>
            <p
              className="tag"
              style={{ margin: '12px 0 26px', fontSize: compact ? 15 : 18, color: 'var(--groc)' }}
            >
              Chief neighbourhood security officer
            </p>

            <p style={{ maxWidth: 560, fontSize: 18, lineHeight: 1.5, margin: '0 0 16px' }}>
              The footage here is the real Rocco, unchanged. No AI-generated dog stands in for him
              at any point, and the clip is treated conservatively: a gentle contrast lift, no
              sharpening, no invented detail.
            </p>
            <p style={{ maxWidth: 560, fontSize: 18, lineHeight: 1.5, margin: 0 }}>
              The RoccoVision layer annotates only what is genuinely visible in specific frames.
              The mission narration is fiction, and the interface says so on every card.
            </p>

            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))',
                gap: 0,
                margin: '34px 0 0',
                borderTop: 'var(--rule-med) solid var(--tinta)',
              }}
            >
              <Stat label="Observations" value={String(ROCCO_OBSERVATIONS.observations.length)} />
              <Stat label="Logged unknowns" value={String(ROCCO_OBSERVATIONS.uncertainties.length)} />
              <Stat label="Footage" value="19.5s" />
              <Stat label="Descent" value="18 000km" />
            </dl>
          </div>
        </div>
      </section>

      {/* ═══════════════ UNCERTAINTIES: stacked ledger on bone ═══════════════ */}
      <section style={{ background: 'var(--os)' }}>
        <Wrap>
          <SectionHead index="02" kicker="Honesty layer" title="What the footage cannot tell us" />
          <p style={{ maxWidth: 620, margin: '0 0 34px', fontSize: 18 }}>
            An analysis layer that only ever produces confident answers is a bad analysis layer.
            These are the questions this project refuses to answer.
          </p>

          <div style={{ borderTop: 'var(--rule-thick) solid var(--tinta)' }}>
            {ROCCO_OBSERVATIONS.uncertainties.map((u, i) => (
              <div
                key={u.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: compact ? '1fr' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)',
                  gap: compact ? 8 : 28,
                  padding: compact ? '18px 0' : '24px 0',
                  borderBottom: 'var(--rule-thin) solid var(--tinta)',
                  /* Alternate the inset so the ledger never reads as a uniform stack. */
                  paddingLeft: !compact && i % 2 === 1 ? 46 : 0,
                }}
              >
                <h3 className="poster" style={{ fontSize: compact ? 21 : 27 }}>
                  {u.question}
                </h3>
                <p style={{ margin: 0, fontSize: 17, lineHeight: 1.45 }}>{u.reason}</p>
              </div>
            ))}
          </div>
        </Wrap>
      </section>

      {/* ═══════════════ DESCENT: a timetable on deep blue ═══════════════ */}
      <section
        className="on-blue grain"
        style={{
          position: 'relative',
          background: 'var(--blau-nit)',
          color: 'var(--os)',
          borderTop: 'var(--rule-thick) solid var(--tinta)',
        }}
      >
        <Wrap>
          <SectionHead index="03" kicker="Geography" title="A real descent" inverted />
          <p style={{ maxWidth: 640, margin: '0 0 34px', fontSize: 18 }}>
            The camera follows genuine WGS84 coordinates along a great-circle path, with altitude
            interpolated logarithmically so each order of magnitude gets roughly equal screen time.
            That is what makes an eighteen-thousand-kilometre fall feel continuous rather than
            like a zoom.
          </p>

          <ol style={{ listStyle: 'none', margin: 0, padding: 0, borderTop: 'var(--rule-med) solid var(--os)' }}>
            {DESCENT_KEYFRAMES.map((k, i) => (
              <li
                key={k.id}
                className="tag"
                style={{
                  display: 'grid',
                  gridTemplateColumns: compact ? '1fr auto' : '28px minmax(0, 1fr) 150px 110px',
                  gap: 16,
                  alignItems: 'center',
                  padding: '15px 0',
                  borderBottom: '2px solid rgba(242,235,220,.3)',
                  fontSize: compact ? 14 : 16,
                }}
              >
                {!compact && <span style={{ color: 'var(--groc)' }}>{i + 1}</span>}
                <span style={{ letterSpacing: '0.1em' }}>{k.label}</span>
                {!compact && (
                  <span style={{ opacity: 0.72 }}>{formatLatLon({ lat: k.lat, lon: k.lon }, 2)}</span>
                )}
                <span style={{ color: 'var(--groc)', textAlign: 'right', fontWeight: 700 }}>
                  {k.altitude >= 1000
                    ? `${Math.round(k.altitude / 1000).toLocaleString('en-GB')} km`
                    : `${k.altitude} m`}
                </span>
              </li>
            ))}
          </ol>

          <p style={{ maxWidth: 640, marginTop: 26, fontSize: 16, lineHeight: 1.5, opacity: 0.86 }}>
            The Badalona coordinate is a public city-centre reference point chosen as a visual
            destination. It is not Rocco&rsquo;s home, not his walking route, and not a derived
            filming location. No private location appears anywhere in this project.
          </p>
        </Wrap>
      </section>

      <CreditsPanel />

      {/* ═══════════════ FOOTER ═══════════════ */}
      <footer
        style={{
          background: 'var(--tinta)',
          color: 'var(--os)',
          padding: '40px 0 56px',
          fontSize: 15,
        }}
      >
        <div style={{ maxWidth: 'var(--maxw)', margin: '0 auto', padding: '0 var(--gutter)' }}>
          <p className="tag" style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--groc)' }}>
            Attribution
          </p>
          <p style={{ margin: '0 0 10px', lineHeight: 1.6 }}>
            {requiredAttributions().join(' · ')}
          </p>
          <p style={{ margin: 0, lineHeight: 1.6, opacity: 0.8 }}>
            Imagery courtesy NASA Earth Observatory (public domain). Footage and photographs of
            Rocco are the property of his owner and are used with permission.
          </p>
        </div>
      </footer>
    </>
  );
}

/* ───────────── presentational helpers ───────────── */

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        maxWidth: 'var(--maxw)',
        margin: '0 auto',
        padding: 'clamp(48px, 7vw, 86px) var(--gutter)',
      }}
    >
      {children}
    </div>
  );
}

function SectionHead({
  index,
  kicker,
  title,
  inverted = false,
}: {
  index: string;
  kicker: string;
  title: string;
  inverted?: boolean;
}) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div
        className="tag"
        style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, marginBottom: 10 }}
      >
        <span
          style={{
            background: inverted ? 'var(--groc)' : 'var(--vermell)',
            color: inverted ? 'var(--tinta)' : 'var(--os)',
            padding: '3px 9px',
          }}
        >
          {index}
        </span>
        <span>{kicker}</span>
      </div>
      <h2 className="poster" style={{ fontSize: 'clamp(38px, 5.4vw, 74px)' }}>
        {title}
      </h2>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ padding: '16px 14px 16px 0' }}>
      <dt className="tag" style={{ fontSize: 12, marginBottom: 4, opacity: 0.85 }}>
        {label}
      </dt>
      <dd className="poster" style={{ margin: 0, fontSize: 28, color: 'var(--groc)' }}>
        {value}
      </dd>
    </div>
  );
}
