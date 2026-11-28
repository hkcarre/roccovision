#!/usr/bin/env node
/**
 * Assemble captured frames + the mixed audio into deliverable video.
 *
 *   node pipelines/render/encode.mjs [--frames output/frames/vertical]
 *                                    [--fps 30] [--name roccovision-vertical]
 *                                    [--subs burn|soft|none]
 *
 * Produces an H.264 / AAC MP4 with faststart, plus a poster and a social
 * thumbnail. Subtitles are burnt in by default because most social feeds play
 * muted and ignore a soft subtitle track.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, access } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../lib/load-timeline.mjs';

const run = promisify(execFile);

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : fallback;
};

const FRAMES = path.resolve(ROOT, arg('frames', 'output/frames/vertical'));
const FPS = Number(arg('fps', '30'));
const NAME = arg('name', 'roccovision-vertical');
const SUBS = arg('subs', 'burn');
/*
 * Output dimensions default to whatever the captured frames actually are.
 *
 * They used to default to 1080x1920 regardless of input. Encoding the 16:9
 * capture without remembering to pass --width/--height therefore produced a
 * 1080x1920 file: no error, no warning, a playable MP4, and a horizontal cut
 * squeezed into a portrait frame. The letterboxing even looked deliberate.
 *
 * Measuring the source is the only default that cannot be silently wrong.
 * Explicit --width/--height still win, for a genuine rescale.
 */
let W = Number(arg('width', '0'));
let H = Number(arg('height', '0'));

const AUDIO = path.join(ROOT, 'assets/audio/mix.wav');
const SRT = path.join(ROOT, 'output/video/roccovision.srt');
const OUT_DIR = path.join(ROOT, 'output/video');
const THUMB_DIR = path.join(ROOT, 'output/thumbnails');

await mkdir(OUT_DIR, { recursive: true });
await mkdir(THUMB_DIR, { recursive: true });

const frames = (await readdir(FRAMES)).filter((f) => f.endsWith('.jpg'));
if (frames.length === 0) {
  console.error(`No frames in ${FRAMES}. Run pipelines/render/capture.mjs first.`);
  process.exit(1);
}

if (!W || !H) {
  const probe = path.join(FRAMES, frames.slice().sort()[0]);
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', probe,
  ]);
  const [pw, ph] = stdout.trim().split('x').map(Number);
  if (!pw || !ph) {
    console.error(`Could not read dimensions from ${probe}. Pass --width= and --height=.`);
    process.exit(1);
  }
  W = W || pw;
  H = H || ph;
  console.log(`Source frames are ${pw}x${ph}; encoding at ${W}x${H}.`);
}

/*
 * Refuse to encode a capture that has not finished.
 *
 * A previous run's frames sit on disk while the next capture starts up, so
 * "the right number of files exist" is not proof of anything - encoding in
 * that window produced a film from the old capture, with last-run artefacts
 * baked in, and nothing complained. The marker is written only after the
 * final frame lands.
 */
await access(path.join(FRAMES, 'CAPTURE_COMPLETE')).catch(() => {
  console.error(
    `${FRAMES} has ${frames.length} frames but no CAPTURE_COMPLETE marker.\n` +
      'That capture is still running or it failed. Let it finish, then encode.',
  );
  process.exit(1);
});

console.log(`${frames.length} frames at ${FPS} fps = ${(frames.length / FPS).toFixed(2)}s`);

await access(AUDIO).catch(() => {
  console.error(`Missing ${AUDIO}. Run pipelines/narration/synthesize.mjs first.`);
  process.exit(1);
});

const outFile = path.join(OUT_DIR, `${NAME}.mp4`);

/*
 * Subtitle burn-in.
 *
 * The force_style keeps captions inside the safe area that TikTok, Reels and
 * Shorts overlay their own UI onto - a caption at the true bottom of a 9:16
 * frame is covered by the caption field and the share buttons on every one of
 * them, so MarginV is deliberately generous.
 */
const escapedSrt = SRT.replace(/\\/g, '/').replace(/:/g, '\\:');
/*
 * Sizes are in libass's virtual 288-unit height, so the on-screen result is
 * the value here times (frame height / 288): 6.67x for 1080x1920, 3.75x for
 * 1920x1080. Getting that wrong is why the first 16:9 cut put the caption
 * straight through the scene title - MarginV 40 landed 150 px up, right where
 * the title sits.
 *
 * Vertical keeps a generous margin to clear the UI that TikTok, Reels and
 * Shorts overlay on the bottom of the frame. Horizontal has no such overlay,
 * so the caption sits low and out of the title's way.
 */
const vertical = H > W;
const style =
  `FontName=Arial,Fontsize=${vertical ? 17 : 12},` +
  'PrimaryColour=&H00FFFFFF,OutlineColour=&H90000000,' +
  `BorderStyle=3,Outline=2,Shadow=0,Alignment=2,MarginV=${vertical ? 96 : 14},Bold=1`;

/*
 * Colour range.
 *
 * JPEG frames decode as full-range (yuvj420p). Handing that straight to
 * libx264 produces a file tagged full-range, which every social platform then
 * re-interprets as limited - crushing blacks and clipping highlights on a film
 * that is mostly dark. The scale filter does the conversion explicitly and the
 * output is tagged bt709 limited.
 */
const vf = [
  `scale=${W}:${H}:force_original_aspect_ratio=decrease:in_range=full:out_range=tv`,
  `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=#04060c`,
  'format=yuv420p',
  ...(SUBS === 'burn' ? [`subtitles='${escapedSrt}':force_style='${style}'`] : []),
].join(',');

const args = [
  '-v', 'error', '-stats', '-y',
  '-framerate', String(FPS),
  '-i', path.join(FRAMES, 'f%05d.jpg'),
  '-i', AUDIO,
  '-vf', vf,
  '-c:v', 'libx264',
  '-preset', 'slow',
  // CRF 20 with an 8 Mbps ceiling. The film grain overlay is expensive to
  // encode, and an uncapped CRF 19 produced a 67 MB file - well above what
  // social platforms will keep at full quality anyway.
  '-crf', '20',
  '-maxrate', '8M',
  '-bufsize', '16M',
  '-profile:v', 'high',
  '-level', '4.1',
  '-pix_fmt', 'yuv420p',
  '-color_range', 'tv',
  '-colorspace', 'bt709',
  '-color_primaries', 'bt709',
  '-color_trc', 'bt709',
  // A 2-second GOP keeps social platforms' re-encoders happy.
  '-g', String(FPS * 2),
  '-c:a', 'aac',
  '-b:a', '192k',
  '-ar', '48000',
  '-ac', '2',
  '-movflags', '+faststart',
  '-shortest',
];

if (SUBS === 'soft') {
  args.push('-i', SRT, '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng');
}

args.push(outFile);

console.log('Encoding...');
await run('ffmpeg', args, { maxBuffer: 1024 * 1024 * 32 });

// Poster: a frame from the reveal, which is the most shareable still.
await run('ffmpeg', [
  '-v', 'error', '-y',
  '-ss', '50', '-i', outFile,
  '-frames:v', '1', '-q:v', '2',
  path.join(THUMB_DIR, `${NAME}-poster.jpg`),
]);

// Social thumbnail: the moment Rocco appears.
await run('ffmpeg', [
  '-v', 'error', '-y',
  '-ss', '26', '-i', outFile,
  '-frames:v', '1', '-q:v', '2',
  path.join(THUMB_DIR, `${NAME}-thumb.jpg`),
]);

const { stdout } = await run('ffprobe', [
  '-v', 'error',
  '-show_entries', 'format=duration,size,bit_rate',
  '-show_entries', 'stream=codec_name,width,height,r_frame_rate,channels',
  '-of', 'default=nw=1',
  outFile,
]);

console.log(`\nWrote ${path.relative(ROOT, outFile)}`);
console.log(stdout.trim().split('\n').map((l) => '  ' + l).join('\n'));
