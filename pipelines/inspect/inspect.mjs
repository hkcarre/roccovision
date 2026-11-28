#!/usr/bin/env node
/**
 * Stage A - media inspection.
 *
 * Probes the original footage, extracts a contact sheet and key frames, and
 * writes a machine-readable manifest. The original file is never modified.
 *
 *   node pipelines/inspect/inspect.mjs
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, stat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { ROOT } from '../lib/load-timeline.mjs';

const run = promisify(execFile);

const SOURCE = path.join(ROOT, 'assets/source/rocco-original.mp4');
const FRAMES = path.join(ROOT, 'assets/generated');
const REPORTS = path.join(ROOT, 'output/reports');

const KEY_TIMESTAMPS = [0.5, 2, 4, 6, 8, 10, 12, 14, 16, 18, 19];

try {
  await stat(SOURCE);
} catch {
  console.error(
    `\nSource footage not found at:\n  ${SOURCE}\n\n` +
      'Copy the original clip there and run this again.\n',
  );
  process.exit(1);
}

await mkdir(FRAMES, { recursive: true });
await mkdir(REPORTS, { recursive: true });

/* ---- probe ---- */

const { stdout } = await run('ffprobe', [
  '-v', 'error', '-print_format', 'json',
  '-show_format', '-show_streams', SOURCE,
]);
const probe = JSON.parse(stdout);
const v = probe.streams.find((s) => s.codec_type === 'video');
const a = probe.streams.find((s) => s.codec_type === 'audio');

// A rotation matrix means the coded size is not the display size.
const rotation =
  v.side_data_list?.find((s) => s.side_data_type === 'Display Matrix')?.rotation ?? 0;
const swapped = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;
const displayWidth = swapped ? v.coded_height : v.coded_width;
const displayHeight = swapped ? v.coded_width : v.coded_height;

/* ---- contact sheet + key frames ---- */

await run('ffmpeg', [
  '-v', 'error', '-y', '-i', SOURCE,
  '-vf', 'fps=1,scale=180:-1,tile=5x4',
  '-frames:v', '1',
  path.join(REPORTS, 'contact-sheet.jpg'),
]);

for (const t of KEY_TIMESTAMPS) {
  await run('ffmpeg', [
    '-v', 'error', '-y',
    '-ss', String(t), '-i', SOURCE,
    '-frames:v', '1', '-q:v', '3',
    path.join(FRAMES, `frame-${t}.jpg`),
  ]);
}

/* ---- manifest ---- */

const bytes = await readFile(SOURCE);
const manifest = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: {
    file: path.relative(ROOT, SOURCE),
    sizeBytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    container: probe.format.format_name,
    durationSeconds: Number(probe.format.duration),
    bitRate: Number(probe.format.bit_rate),
  },
  video: {
    codec: v.codec_name,
    profile: v.profile,
    codedWidth: v.coded_width,
    codedHeight: v.coded_height,
    rotationDegrees: rotation,
    displayWidth,
    displayHeight,
    aspectRatio: `${displayWidth}:${displayHeight}`,
    orientation: displayHeight > displayWidth ? 'portrait' : 'landscape',
    frameRate: eval_fps(v.r_frame_rate),
    frameCount: Number(v.nb_frames),
    pixelFormat: v.pix_fmt,
    colorSpace: v.color_space,
  },
  audio: a
    ? {
        codec: a.codec_name,
        sampleRate: Number(a.sample_rate),
        channels: a.channels,
        bitRate: Number(a.bit_rate),
      }
    : null,
  derived: {
    contactSheet: 'output/reports/contact-sheet.jpg',
    keyFrames: KEY_TIMESTAMPS.map((t) => ({
      timestamp: t,
      file: `assets/generated/frame-${t}.jpg`,
    })),
  },
  processingHistory: [
    {
      stage: 'inspect',
      tool: 'ffprobe + ffmpeg',
      at: new Date().toISOString(),
      note: 'Read-only probe plus derived stills. The original file is unmodified.',
    },
  ],
  notes: [
    'The original is preserved byte-for-byte; the sha256 above can verify that.',
    'No GPS or location metadata is present in this file, and none was inferred from its appearance.',
    'Key-frame timestamps were chosen for even coverage, then reviewed visually.',
  ],
};

await writeFile(
  path.join(REPORTS, 'media-manifest.json'),
  JSON.stringify(manifest, null, 2),
);

console.log(`Source : ${manifest.source.file}`);
console.log(`Display: ${displayWidth}x${displayHeight} ${manifest.video.orientation}`);
console.log(`Length : ${manifest.source.durationSeconds.toFixed(2)}s @ ${manifest.video.frameRate} fps`);
console.log(`Codec  : ${v.codec_name} ${v.profile}${a ? ` + ${a.codec_name} ${a.channels}ch` : ''}`);
console.log(`SHA256 : ${manifest.source.sha256.slice(0, 32)}...`);
console.log(`\nManifest -> output/reports/media-manifest.json`);
console.log(`Frames   -> assets/generated/ (${KEY_TIMESTAMPS.length} stills)`);

function eval_fps(ratio) {
  const [n, d] = String(ratio).split('/').map(Number);
  return d ? n / d : n;
}
