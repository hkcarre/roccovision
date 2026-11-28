'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SCENES, buildSubtitleCues, totalDurationMs } from '@roccovision/timeline';
import { telemetryFor } from '@/lib/descent';
import { formatAltitude } from '@/lib/geospatial';
import { useTimeline, TOTAL_MS } from '@/lib/useTimeline';
import { usePrefersReducedMotion, useWebGLSupport, useIsCompact, announce } from '@/lib/accessibility';
import SceneController from './SceneController';
import SoundToggle from '../ui/SoundToggle';
import NarrationTrack from '../audio/NarrationTrack';
import SoundPrompt from '../audio/SoundPrompt';
import ModeSelector from '../ui/ModeSelector';
import type { HudMode } from '../rocco/RoccoVisionHUD';

const CUES = buildSubtitleCues();

export default function CinematicPlayer({
  autoplay = false,
  deterministic = false,
  onExit,
}: {
  autoplay?: boolean;
  deterministic?: boolean;
  onExit?: () => void;
}) {
  const { ms, scene, localMs, progress, globalProgress, playing, controls } = useTimeline(autoplay);
  const reducedMotion = usePrefersReducedMotion();
  const webglSupported = useWebGLSupport();
  const compact = useIsCompact();

  const [muted, setMuted] = useState(true);
  const [mode, setMode] = useState<HudMode>('comedy');
  const stageRef = useRef<HTMLDivElement>(null);
  const lastSceneId = useRef(scene.id);

  // Tell screen-reader users which scene they are in.
  useEffect(() => {
    if (lastSceneId.current !== scene.id) {
      lastSceneId.current = scene.id;
      announce(`Scene: ${scene.title}. ${scene.narration ?? ''}`);
    }
  }, [scene.id, scene.title, scene.narration]);

  // Keyboard transport.
  // The handler needs the current playhead for relative seeks, but must not
  // re-subscribe when it changes: depending on `ms` tore the listener down and
  // rebuilt it on every animation frame, and key presses landed in the gap.
  const msRef = useRef(ms);
  msRef.current = ms;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          controls.toggle();
          break;
        case 'ArrowRight':
          e.preventDefault();
          controls.seek(msRef.current + 2000);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          controls.seek(msRef.current - 2000);
          break;
        case 'm':
        case 'M':
          setMuted((v) => !v);
          break;
        case 'r':
        case 'R':
          controls.restart();
          break;
        case 'Escape':
          onExit?.();
          break;
        default:
          if (/^[1-6]$/.test(e.key)) {
            const target = SCENES[Number(e.key) - 1];
            if (target) controls.seekScene(target.id);
          }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controls, onExit]);

  const caption = useMemo(() => CUES.find((c) => ms >= c.startMs && ms < c.endMs), [ms]);

  // Live telemetry, from the same helper that positions the camera - so the
  // numbers on screen are the camera's actual state, not a parallel guess.
  const telemetry = useMemo(
    () => telemetryFor(scene.renderer, ms, progress),
    [ms, progress, scene.renderer],
  );

  const titleOpacity = computeTitleOpacity(localMs, scene.durationMs, scene.renderer === 'composite');

  return (
    <div
      ref={stageRef}
      className="grain"
      role="region"
      aria-label="RoccoVision cinematic experience"
      style={{ position: 'fixed', inset: 0, background: 'var(--tinta)', overflow: 'hidden' }}
    >
      <SceneController
        scene={scene}
        localMs={localMs}
        progress={progress}
        ms={ms}
        mode={mode}
        muted={muted}
        playing={playing}
        deterministic={deterministic}
        reducedMotion={reducedMotion}
        webglSupported={webglSupported}
        compact={compact}
      />

      {/* The narration + score, locked to the same clock as the picture.
          In deterministic capture the film takes its audio from FFmpeg, so the
          element is disabled to keep frames reproducible. */}
      <NarrationTrack ms={ms} playing={playing} muted={muted} enabled={!deterministic} />

      {/* Not during capture: the film carries its own audio and an overlay
          button would be burnt into every frame. */}
      {!deterministic && <SoundPrompt muted={muted} onUnmute={() => setMuted(false)} />}

      {/* ---------- Titles ---------- */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: scene.renderer === 'composite' ? 'center' : 'end start',
          padding: compact ? '0 20px 150px' : '0 48px 170px',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <div
          style={{
            opacity: titleOpacity,
            transform: `translateY(${(1 - titleOpacity) * 14}px)`,
            transition: reducedMotion ? 'none' : 'opacity 500ms, transform 500ms',
            textAlign: scene.renderer === 'composite' ? 'center' : 'left',
            maxWidth: 760,
          }}
        >
          {/*
            Poster titling: a solid ochre kicker block, then the name set in
            Anton. The previous version leaned on a gradient fill and a soft
            drop shadow to separate type from picture; a flat block behind the
            kicker and a hard ink edge on the letterforms does it better and
            survives compression far more cleanly.
          */}
          {scene.overlaySubtitle && scene.renderer !== 'composite' && (
            <div
              className="tag"
              style={{
                display: 'inline-block',
                marginBottom: 10,
                fontSize: 'clamp(11px, 1.6vmin, 16px)',
                fontWeight: 700,
                background: 'var(--groc)',
                color: 'var(--tinta)',
                padding: '4px 10px',
              }}
            >
              {scene.overlaySubtitle}
            </div>
          )}
          {scene.overlayTitle && (
            <h2
              className="poster"
              style={{
                /*
                 * Sized against the viewport's SHORT edge, not its width. The
                 * film is captured at 1080x1920, where `5.2vw` produced a 56 px
                 * closing title on a 1920 px tall frame - right for a desktop
                 * page, far too small for a vertical video watched at arm's
                 * length.
                 */
                fontSize:
                  scene.renderer === 'composite'
                    ? 'clamp(34px, 11vmin, 104px)'
                    : 'clamp(28px, 8.4vmin, 84px)',
                whiteSpace: 'pre-line',
                color: 'var(--os)',
                textShadow:
                  '3px 3px 0 var(--tinta), -1px -1px 0 var(--tinta), 1px -1px 0 var(--tinta), -1px 1px 0 var(--tinta)',
              }}
            >
              {scene.overlayTitle}
            </h2>
          )}
          {scene.overlaySubtitle && scene.renderer === 'composite' && (
            <p
              className="tag"
              style={{
                display: 'inline-block',
                marginTop: 18,
                fontSize: 'clamp(12px, 2vmin, 18px)',
                fontWeight: 600,
                background: 'var(--os)',
                color: 'var(--tinta)',
                padding: '6px 12px',
              }}
            >
              {scene.overlaySubtitle}
            </p>
          )}
        </div>
      </div>

      {/* ---------- Telemetry ---------- */}
      {telemetry && (
        <div
          aria-hidden="true"
          className="tag"
          style={{
            position: 'absolute',
            top: 'calc(env(safe-area-inset-top, 0px) + 16px)',
            right: 16,
            textAlign: 'right',
            fontSize: 'clamp(11px, 1.5vmin, 15px)',
            lineHeight: 1.5,
            color: 'var(--os)',
            background: 'var(--tinta)',
            border: '2px solid var(--os)',
            padding: '6px 10px',
            zIndex: 10,
          }}
        >
          <div style={{ color: 'var(--groc)', fontWeight: 700 }}>{telemetry.label}</div>
          <div>
            {Math.abs(telemetry.lat).toFixed(4)}&deg; {telemetry.lat >= 0 ? 'N' : 'S'}
          </div>
          <div>
            {Math.abs(telemetry.lon).toFixed(4)}&deg; {telemetry.lon >= 0 ? 'E' : 'W'}
          </div>
          <div>ALT {formatAltitude(telemetry.altitude)}</div>
        </div>
      )}

      {/* ---------- Captions ---------- */}
      <div
        aria-live="off"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: compact ? 92 : 104,
          display: 'grid',
          placeItems: 'center',
          padding: '0 20px',
          pointerEvents: 'none',
          zIndex: 12,
        }}
      >
        {caption && (
          <p
            style={{
              margin: 0,
              maxWidth: 680,
              textAlign: 'center',
              fontSize: 'clamp(15px, 2.3vmin, 23px)',
              fontWeight: 600,
              lineHeight: 1.26,
              color: 'var(--tinta)',
              background: 'var(--os)',
              border: '3px solid var(--tinta)',
              padding: '7px 15px',
            }}
          >
            {caption.text}
          </p>
        )}
      </div>

      {/* ---------- Transport ---------- */}
      <div
        data-transport="true"
        className="on-blue"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: `14px ${compact ? 14 : 22}px calc(env(safe-area-inset-bottom, 0px) + 16px)`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: 'var(--tinta)',
          borderTop: 'var(--rule-med) solid var(--os)',
          zIndex: 15,
        }}
      >
        <button
          className="btn"
          onClick={() => controls.toggle()}
          aria-label={playing ? 'Pause the film' : 'Play the film'}
          style={{ padding: '11px 18px', fontSize: 14 }}
        >
          {playing ? 'Pause' : ms >= TOTAL_MS ? 'Replay' : 'Play'}
        </button>

        <ProgressBar
          globalProgress={globalProgress}
          onSeek={(p) => controls.seek(p * totalDurationMs())}
          sceneTitle={scene.title}
        />

        {!compact && <ModeSelector mode={mode} onChange={setMode} />}
        <SoundToggle muted={muted} onToggle={() => setMuted((v) => !v)} />

        {onExit && (
          <button
            className="btn"
            onClick={onExit}
            aria-label="Exit the film and return to the overview"
            style={{ padding: '11px 16px', fontSize: 14 }}
          >
            Exit
          </button>
        )}
      </div>

      {compact && (
        <div data-transport="true" style={{ position: 'absolute', bottom: 74, left: 14, zIndex: 15 }}>
          <ModeSelector mode={mode} onChange={setMode} compact />
        </div>
      )}

      {/* ---------- Accessible transcript ---------- */}
      <div className="sr-only">
        <h3>Transcript</h3>
        <ol>
          {SCENES.map((s) => (
            <li key={s.id}>
              <strong>{s.title}.</strong> {s.narration}
            </li>
          ))}
        </ol>
        <p>
          Keyboard controls: space toggles playback, left and right arrows skip two seconds, keys
          one to six jump to a scene, M toggles sound, R restarts, Escape exits.
        </p>
      </div>
    </div>
  );
}

function ProgressBar({
  globalProgress,
  onSeek,
  sceneTitle,
}: {
  globalProgress: number;
  onSeek: (p: number) => void;
  sceneTitle: string;
}) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <input
        type="range"
        min={0}
        max={1000}
        value={Math.round(globalProgress * 1000)}
        onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        aria-label={`Timeline position. Current scene: ${sceneTitle}`}
        style={{
          width: '100%',
          accentColor: '#f0a830',
          cursor: 'pointer',
          height: 4,
        }}
      />
      <div
        className="tag"
        style={{
          marginTop: 4,
          fontSize: 9,
          letterSpacing: '0.2em',
          color: 'var(--os)',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {sceneTitle}
      </div>
    </div>
  );
}

/**
 * Titles punch in, hold, and get out of the way.
 *
 * The first cut held each title for its whole scene, which left the ROCCOVISION
 * card fighting the ROCCOVISION title for thirteen seconds. A title is a
 * caption for a moment, not a permanent label, so it now clears after about
 * four seconds - except on the final card, which is the ending and holds.
 */
function computeTitleOpacity(localMs: number, durationMs: number, hold = true): number {
  const inStart = 260;
  const fadeIn = 620;
  if (localMs < inStart) return 0;
  if (localMs < inStart + fadeIn) return (localMs - inStart) / fadeIn;

  if (hold) {
    // Final card: stay up, then fade just before the end.
    const remaining = durationMs - localMs;
    return remaining < 900 ? Math.max(0, remaining / 900) : 1;
  }

  const holdUntil = Math.min(4100, durationMs - 900);
  if (localMs < holdUntil) return 1;
  const fadeOut = 700;
  return Math.max(0, 1 - (localMs - holdUntil) / fadeOut);
}
