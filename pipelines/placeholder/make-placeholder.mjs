#!/usr/bin/env node
/**
 * Synthesise stand-in footage so the whole pipeline runs without the real
 * material.
 *
 *   node pipelines/placeholder/make-placeholder.mjs
 *   node pipelines/placeholder/make-placeholder.mjs --force   overwrite real footage
 *
 * WHY THIS EXISTS
 *
 * The filmed footage of Rocco is not redistributable, so the public mirror of
 * this repository does not carry it. Without something in its place the build
 * stops at the first stage: `inspect.mjs` has no video to read, the vision
 * package's evidence frames do not exist, and the site renders an empty video
 * element. A clone would be a code museum rather than something you can run.
 *
 * This writes a clip with the same contract as the original - 1024x576, 19.5 s,
 * 30 fps, H.264 + yuv420p - so every downstream stage behaves exactly as it
 * does on the real material. Swap the real file in and nothing else changes.
 *
 * WHY IT IS DRAWN RATHER THAN SHIPPED
 *
 * A placeholder image committed to the repository would be one more asset with
 * a licence to track. This one is computed: FFmpeg's `gradients` source and
 * three `drawbox` passes, all of it arithmetic, so it inherits this project's
 * licence and nothing else's.
 *
 * WHY THERE IS NO TEXT ON IT
 *
 * `drawtext` needs a font file. On Linux and macOS fontconfig finds one; on
 * Windows it does not, and hardcoding a path to C:\Windows\Fonts would make
 * the one script whose job is portability the least portable thing here. The
 * clip says what it is through its design instead: a flat synthetic gradient,
 * a tracking reticle with nothing inside it, and a scanline. Nobody will
 * mistake it for a dog.
 *
 * WHY IT NEVER HOLDS STILL
 *
 * `validate.mjs` runs `freezedetect` over the finished film and fails on an
 * unintended frozen sequence. A static placeholder would trip it and the
 * failure would look like a bug in the encoder. Every element here moves on a
 * period that does not divide into any other, so no two frames repeat.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, access, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const force = process.argv.includes('--force');

/* The contract the real footage satisfies. Downstream stages assume all of it:
 * `scenes.ts` slices `sourceVideoRange` out of 19.5 s, `inspect.mjs` samples
 * frames up to 19 s, and the encoder expects square pixels. */
const W = 1024;
const H = 576;
const FPS = 30;
const DUR = 19.5;

const SOURCE = path.join(ROOT, 'assets/source');
const WEB_MEDIA = path.join(ROOT, 'apps/web/public/media');
const WEB_POSTERS = path.join(ROOT, 'apps/web/public/posters');

const CLIP = path.join(SOURCE, 'rocco-original.mp4');

const exists = async (f) => {
  try {
    await access(f);
    return true;
  } catch {
    return false;
  }
};

/* ------------------------------------------------------------------ *
 * The clip
 * ------------------------------------------------------------------ */

/**
 * Build the filter chain.
 *
 * The palette is the site's: near-black with a violet cast, a pale bone accent.
 * Shapes only, driven by `t`, which drawbox evaluates per frame.
 */
function filterGraph() {
  // Subject: a pale block on a Lissajous path. Horizontal and vertical periods
  // are 7 s and 4.3 s, which share no common multiple inside the clip, so the
  // path never retraces itself.
  const sx = `(${W}-220)/2+300*sin(2*PI*t/7)`;
  const sy = `(${H}-150)/2+120*sin(2*PI*t/4.3)`;

  // Reticle: tracks the subject with a lag, so the two separate and rejoin.
  // This is the RoccoVision analysis layer with nothing to analyse.
  const rx = `(${W}-260)/2+300*sin(2*PI*(t-0.35)/7)-20`;
  const ry = `(${H}-190)/2+120*sin(2*PI*(t-0.35)/4.3)-20`;

  return [
    // Animated base gradient. `speed` is slow enough to read as a lit room
    // rather than a screensaver.
    `gradients=s=${W}x${H}:r=${FPS}:d=${DUR}:c0=0x0b0a10:c1=0x1d1526:c2=0x120f1a:nb_colors=3:speed=0.015:type=linear`,
    /* No grain filter here, deliberately. `noise` is the obvious way to keep a
     * flat gradient from banding, and it costs 10 MB per two seconds at
     * alls=2 and 17 MB at alls=7 - measured, not guessed - because per-pixel
     * noise is exactly what inter-frame prediction cannot compress. Without
     * it the whole clip is about 230 KB, which is the difference between a
     * mirror anyone can clone and one nobody will. Banding on a placeholder
     * is a cosmetic problem; a 165 MB placeholder is a real one. A low CRF
     * below takes the edge off instead. */
    // The subject.
    `drawbox=x='${sx}':y='${sy}':w=220:h=150:color=0xe8e2d9@0.82:t=fill`,
    // Reticle brackets: two L-shapes made from four thin boxes.
    `drawbox=x='${rx}':y='${ry}':w=60:h=3:color=0xc9a227@0.9:t=fill`,
    `drawbox=x='${rx}':y='${ry}':w=3:h=60:color=0xc9a227@0.9:t=fill`,
    `drawbox=x='${rx}+260-60':y='${ry}+190-3':w=60:h=3:color=0xc9a227@0.9:t=fill`,
    `drawbox=x='${rx}+260-3':y='${ry}+190-60':w=3:h=60:color=0xc9a227@0.9:t=fill`,
    // Scanline on a 2.9 s period: the third incommensurate rhythm.
    `drawbox=x=0:y='mod(t*${H}/2.9\\,${H})':w=${W}:h=2:color=0x8f7bb8@0.35:t=fill`,
    `format=yuv420p`,
  ].join(',');
}

async function makeClip() {
  await mkdir(SOURCE, { recursive: true });
  await run('ffmpeg', [
    '-v', 'error', '-y',
    /*
     * BOTH inputs first, then every output option. This order is not a style
     * choice - FFmpeg applies an option to the next file mentioned after it,
     * so an encoder flag placed before an `-i` is read as a DECODER for that
     * input. With the audio input last, `-c:v libx264` was being applied to
     * anullsrc, and FFmpeg failed with "Unknown decoder 'libx264'" before it
     * drew a single frame. Caught by running this in a clean clone, which is
     * the only place it could be caught: the real repository has footage, so
     * this function never executes there.
     */
    '-f', 'lavfi', '-i', filterGraph(),
    // Silent audio track: the real clip has one, and `inspect.mjs` reports on
    // it. Without it the manifest shape differs between placeholder and real.
    '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${DUR}`,
    '-t', String(DUR),
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    // Tag it the way the real footage is tagged, so the encoder's colour
    // handling is exercised identically.
    '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-colorspace', 'bt709',
    '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '96k',
    '-shortest',
    CLIP,
  ]);
}

/* ------------------------------------------------------------------ *
 * The stills
 * ------------------------------------------------------------------ */

/**
 * Pull the three portraits and the poster out of the clip itself, so the
 * stills and the footage always agree. Taken at times chosen to put the
 * subject and reticle in visibly different relationships.
 */
async function makeStills() {
  const shots = [
    ['rocco-photo-1.jpg', 3.1],
    ['rocco-photo-2.jpg', 9.7],
    ['rocco-photo-3.jpg', 15.2],
  ];
  for (const [name, at] of shots) {
    await run('ffmpeg', [
      '-v', 'error', '-y',
      '-ss', String(at), '-i', CLIP,
      '-frames:v', '1', '-q:v', '3',
      path.join(SOURCE, name),
    ]);
  }
}

/* ------------------------------------------------------------------ *
 * Publish to the site
 * ------------------------------------------------------------------ */

/**
 * The web app reads from its own public directory rather than from
 * `assets/source`, because a Next.js static export only serves what is under
 * `public/`. These are the five paths `verify-assets.mjs` requires.
 */
async function publish() {
  await mkdir(WEB_MEDIA, { recursive: true });
  await mkdir(WEB_POSTERS, { recursive: true });
  const map = [
    ['rocco-original.mp4', path.join(WEB_MEDIA, 'rocco-original.mp4')],
    ['rocco-photo-1.jpg', path.join(WEB_MEDIA, 'rocco-hero.jpg')],
    ['rocco-photo-2.jpg', path.join(WEB_MEDIA, 'rocco-dossier.jpg')],
    ['rocco-photo-3.jpg', path.join(WEB_MEDIA, 'rocco-extra.jpg')],
    ['rocco-photo-1.jpg', path.join(WEB_POSTERS, 'rocco-poster.jpg')],
  ];
  for (const [from, to] of map) await copyFile(path.join(SOURCE, from), to);
}

/* ------------------------------------------------------------------ *
 * Main
 * ------------------------------------------------------------------ */

if ((await exists(CLIP)) && !force) {
  console.log(
    `${path.relative(ROOT, CLIP)} already exists - leaving it alone.\n` +
      'Pass --force to replace it with the placeholder.',
  );
  process.exit(0);
}

console.log(`Drawing placeholder footage: ${W}x${H}, ${DUR}s, ${FPS}fps`);
await makeClip();
console.log('Extracting stills');
await makeStills();
console.log('Publishing to apps/web/public');
await publish();
console.log(
  '\nPlaceholder in place. The full pipeline will now run:\n' +
    '  pnpm pipeline:inspect     frames + manifest + contact sheet\n' +
    '  pnpm pipeline:score       the original score\n' +
    '  pnpm pipeline:mix --no-voice   music-only web audio\n' +
    '  pnpm build                the site\n',
);
