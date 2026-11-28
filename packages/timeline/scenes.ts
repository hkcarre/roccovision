import type { SceneDefinition, SubtitleCue, Timeline } from './types';
import { narrationSpan } from './narration-timing';

/**
 * The RoccoVision cinematic timeline.
 *
 * This is the single source of truth. `apps/web` drives the interactive
 * experience from it and `pipelines/render` renders the video from it, so the
 * film and the site cannot drift apart.
 *
 * Total runtime: 54 s (inside the 45-60 s brief for vertical social video).
 */
export const SCENES: SceneDefinition[] = [
  {
    id: 'universe',
    index: 0,
    title: 'The Universe',
    durationMs: 7000,
    renderer: 'globe',
    narration: 'Somewhere on this planet, a highly classified mission is underway.',
    overlayTitle: 'CLASSIFIED',
    overlaySubtitle: 'ORBITAL SURVEILLANCE // LIVE',
    cameraPreset: 'orbit',
    transition: 'none',
    overlays: ['starfield', 'graticule', 'scanline'],
    intensity: 0.25,
  },
  {
    id: 'badalona',
    index: 1,
    title: 'Destination: Badalona',
    durationMs: 8000,
    renderer: 'globe',
    narration: 'Our intelligence has identified an unusually powerful local figure.',
    overlayTitle: 'BADALONA, CATALONIA',
    overlaySubtitle: '41.4500 N   2.2474 E',
    cameraPreset: 'descent',
    transition: 'none',
    overlays: ['graticule', 'beacon', 'coordinates'],
    intensity: 0.5,
  },
  {
    id: 'neighbourhood',
    index: 2,
    title: 'The Neighbourhood',
    durationMs: 7000,
    renderer: 'map',
    narration: 'He controls these streets. He knows every corner.',
    overlayTitle: 'SECTOR SWEEP',
    overlaySubtitle: 'OpenStreetMap / approximate public area',
    cameraPreset: 'streets',
    transition: 'luminance-dissolve',
    overlays: ['beacon', 'grid'],
    intensity: 0.7,
  },
  {
    id: 'rocco',
    index: 3,
    title: 'Meet Rocco',
    durationMs: 13000,
    renderer: 'video',
    narration:
      'His name is Rocco. His responsibilities are extensive. His salary is paid entirely in treats.',
    overlayTitle: 'ROCCO',
    overlaySubtitle: 'Chief Neighbourhood Security Officer',
    cameraPreset: 'none',
    transition: 'whip-pan',
    sourceVideoRange: { start: 1.2, end: 14.2 },
    overlays: ['nametag'],
    intensity: 0.55,
  },
  {
    id: 'roccovision',
    index: 4,
    title: 'RoccoVision Activated',
    durationMs: 13000,
    renderer: 'video',
    narration:
      'Current mission: inspect the pavement. Identify suspicious leaves. Supervise the human.',
    overlayTitle: 'ROCCOVISION',
    overlaySubtitle: 'TACTICAL ANALYSIS // FRAME-GROUNDED',
    cameraPreset: 'none',
    transition: 'portal',
    sourceVideoRange: { start: 5.0, end: 18.0 },
    overlays: ['hud', 'observations', 'telemetry'],
    intensity: 0.85,
  },
  {
    id: 'reveal',
    index: 5,
    title: 'The Reveal',
    durationMs: 6000,
    renderer: 'composite',
    narration: 'One small dog. One giant world.',
    overlayTitle: 'ONE SMALL DOG.\nONE GIANT WORLD.',
    overlaySubtitle: 'Built with open-source technology, geospatial data and AI.',
    cameraPreset: 'none',
    transition: 'match-cut',
    // A match cut holds the frame it cut from. In forward playback the video
    // element simply carries over, but stating the frame explicitly means the
    // reveal is correct when the timeline is seeked rather than played - which
    // is how the website, and the determinism test, actually drive it.
    sourceVideoRange: { start: 18.0, end: 18.0 },
    overlays: ['credits', 'particles'],
    intensity: 0.4,
  },
];

export const TIMELINE: Timeline = {
  id: 'roccovision-main',
  fps: 30,
  scenes: SCENES,
};

/** Milliseconds from timeline start to the beginning of `sceneId`. */
export function sceneStartMs(sceneId: string, scenes: SceneDefinition[] = SCENES): number {
  let acc = 0;
  for (const s of scenes) {
    if (s.id === sceneId) return acc;
    acc += s.durationMs;
  }
  throw new Error(`Unknown scene id: ${sceneId}`);
}

/** Total timeline runtime in milliseconds. */
export function totalDurationMs(scenes: SceneDefinition[] = SCENES): number {
  return scenes.reduce((sum, s) => sum + s.durationMs, 0);
}

/** The scene active at `ms`, plus its local progress 0..1. */
export function sceneAt(
  ms: number,
  scenes: SceneDefinition[] = SCENES,
): { scene: SceneDefinition; localMs: number; progress: number } {
  const total = totalDurationMs(scenes);
  const clamped = Math.max(0, Math.min(ms, total - 1));
  let acc = 0;
  for (const scene of scenes) {
    if (clamped < acc + scene.durationMs) {
      const localMs = clamped - acc;
      return { scene, localMs, progress: localMs / scene.durationMs };
    }
    acc += scene.durationMs;
  }
  const last = scenes[scenes.length - 1];
  return { scene: last, localMs: last.durationMs, progress: 1 };
}

/** Split a narration line into caption-sized chunks. */
export function splitForCaptions(line: string, maxChars = 42): string[] {
  const sentences = line.split(/(?<=[.!?])\s+/).filter(Boolean);
  const out: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      out.push(sentence);
      continue;
    }
    let current = '';
    for (const word of sentence.split(/\s+/)) {
      if (current && (current + ' ' + word).length > maxChars) {
        out.push(current);
        current = word;
      } else {
        current = current ? current + ' ' + word : word;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

/**
 * How long the last chunk of a line stays up after the voice stops, so the
 * closing words are readable rather than flashing off on the final syllable.
 */
const CAPTION_HOLD_MS = 450;

/**
 * Subtitle cues derived from the timeline narration.
 *
 * Chunks are weighted by length and distributed across the window in which the
 * line is ACTUALLY SPOKEN (see `narration-timing.ts`), not across the scene.
 *
 * The earlier version spread them over the whole scene. Because every scene is
 * substantially longer than its line - `rocco` is 13 s of picture carrying
 * 6.7 s of speech - that put the closing caption of each line on screen up to
 * 3.1 s after those words had been spoken, and left it up as much as 6 s after
 * the line finished. Read the caption, listen for the words, hear nothing:
 * the captions were telling the viewer the audio was broken when it was not.
 *
 * Scenes with no measured voice fall back to the scene-spread behaviour, which
 * is all that is available before the narration has been rendered.
 */
export function buildSubtitleCues(scenes: SceneDefinition[] = SCENES): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let acc = 0;
  for (const scene of scenes) {
    if (scene.narration) {
      const chunks = splitForCaptions(scene.narration);
      const weights = chunks.map((c) => c.length);
      const totalWeight = weights.reduce((a, b) => a + b, 0);

      const spoken = narrationSpan(scene.id);
      let cursor: number;
      let usable: number;
      let hold: number;

      if (spoken) {
        cursor = spoken.startMs;
        usable = spoken.endMs - spoken.startMs;
        // Never let the hold run past the end of the scene.
        hold = Math.min(CAPTION_HOLD_MS, Math.max(0, acc + scene.durationMs - spoken.endMs));
      } else {
        const leadIn = 350;
        const tail = 450;
        cursor = acc + leadIn;
        usable = Math.max(scene.durationMs - leadIn - tail, 800);
        hold = 0;
      }

      chunks.forEach((text, i) => {
        const span = Math.round((weights[i] / totalWeight) * usable);
        const last = i === chunks.length - 1;
        cues.push({ startMs: cursor, endMs: cursor + span + (last ? hold : 0), text });
        cursor += span;
      });
    }
    acc += scene.durationMs;
  }
  return cues;
}

/** Format milliseconds as an SRT timestamp. */
export function srtTime(ms: number): string {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const msec = Math.floor(ms % 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(msec, 3)}`;
}

/** Render the derived cues as an SRT subtitle file. */
export function toSRT(cues: SubtitleCue[] = buildSubtitleCues()): string {
  return (
    cues
      .map((c, i) => `${i + 1}\n${srtTime(c.startMs)} --> ${srtTime(c.endMs)}\n${c.text}`)
      .join('\n\n') + '\n'
  );
}

/** Render the derived cues as a WebVTT file (used by the video element). */
export function toVTT(cues: SubtitleCue[] = buildSubtitleCues()): string {
  const vttTime = (ms: number) => srtTime(ms).replace(',', '.');
  return (
    'WEBVTT\n\n' +
    cues
      .map((c, i) => `${i + 1}\n${vttTime(c.startMs)} --> ${vttTime(c.endMs)}\n${c.text}`)
      .join('\n\n') +
    '\n'
  );
}
