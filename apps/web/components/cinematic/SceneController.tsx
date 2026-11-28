'use client';

import dynamic from 'next/dynamic';
import { useMemo, useRef } from 'react';
import type { SceneDefinition } from '@roccovision/timeline';
import { descentAt } from '@/lib/descent';
import RoccoVideo from '../rocco/RoccoVideo';
import RoccoVisionHUD, { type HudMode } from '../rocco/RoccoVisionHUD';
import ParticleField from '../effects/ParticleField';
import TransitionFX from '../effects/TransitionFX';
import StaticFallback from './StaticFallback';

// Heavy renderers are code-split so the landing view stays light.
const GlobeScene = dynamic(() => import('../globe/GlobeScene'), { ssr: false });
const StreetScene = dynamic(() => import('../globe/StreetScene'), { ssr: false });

const TRANSITION_MS = 900;

/**
 * Owns which renderer holds the frame, and tears the others down.
 *
 * Only one heavy renderer is mounted at a time. The globe and the map never
 * run together - that was measurably the difference between a smooth descent
 * and a stuttering one on integrated graphics.
 */
export default function SceneController({
  scene,
  localMs,
  progress,
  ms,
  mode,
  muted,
  playing,
  deterministic = false,
  reducedMotion = false,
  webglSupported,
  compact = false,
}: {
  scene: SceneDefinition;
  localMs: number;
  progress: number;
  ms: number;
  mode: HudMode;
  muted: boolean;
  playing: boolean;
  deterministic?: boolean;
  reducedMotion?: boolean;
  webglSupported: boolean | null;
  compact?: boolean;
}) {
  const videoRef = useRef(null);

  // Descent progress across BOTH globe scenes, from the one shared helper
  // that the telemetry readout also uses.
  const descent = useMemo(
    () => (scene.renderer === 'globe' ? descentAt(ms) : null),
    [scene.renderer, ms],
  );

  const seconds = ms / 1000;

  // Source-footage playhead for the two video scenes.
  const videoTime = useMemo(() => {
    const range = scene.sourceVideoRange;
    if (!range) return undefined;
    return range.start + (range.end - range.start) * progress;
  }, [scene.sourceVideoRange, progress]);

  const transitionT = Math.min(1, localMs / TRANSITION_MS);
  const noWebGL = webglSupported === false;

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {/* ---- Orbital + descent ---- */}
      {scene.renderer === 'globe' &&
        (noWebGL ? (
          <StaticFallback variant="globe" />
        ) : (
          <GlobeScene
            descent={descent}
            seconds={seconds}
            showBeacon={scene.id === 'badalona' || descent !== null}
            quality={compact ? 'low' : 'high'}
          />
        ))}

      {/* ---- Street level ---- */}
      {scene.renderer === 'map' && (
        <>
          <StaticFallback variant="streets" />
          <StreetScene progress={progress} active reducedMotion={reducedMotion} />
        </>
      )}

      {/* ---- Rocco ---- */}
      {(scene.renderer === 'video' || scene.renderer === 'composite') && (
        <RoccoVideo
          ref={videoRef}
          time={videoTime}
          playing={playing && scene.renderer === 'video'}
          // The mix carries narration and score; the clip's own ambience would
          // fight the narrator for the same frequencies, so it stays muted and
          // the sound toggle governs the mix instead.
          muted
          deterministic={deterministic}
        />
      )}

      {/* ---- RoccoVision analysis layer ---- */}
      {scene.id === 'roccovision' && videoTime !== undefined && (
        <RoccoVisionHUD
          time={videoTime}
          mode={mode}
          compact={compact}
          intensity={Math.min(1, localMs / 700)}
        />
      )}

      {/* ---- Reveal ---- */}
      {scene.renderer === 'composite' && (
        <>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 46%, rgba(4,6,12,.34) 0%, rgba(4,6,12,.9) 56%, #04060c 92%)',
            }}
          />
          <ParticleField
            active
            reducedMotion={reducedMotion}
            density={compact ? 40 : 80}
            time={deterministic ? localMs / 1000 : undefined}
          />
        </>
      )}

      <TransitionFX kind={scene.transition ?? 'none'} t={transitionT} reducedMotion={reducedMotion} />
    </div>
  );
}
