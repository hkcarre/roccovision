#!/usr/bin/env node
/**
 * Automated video QA.
 *
 * Checks the delivered MP4 against the brief rather than against a vibe:
 * duration window, dimensions, codecs, audio presence, subtitle timing, no
 * black frames, no frozen sequences, and no clipped audio.
 *
 *   node pipelines/validate/validate.mjs                                  # vertical
 *   node pipelines/validate/validate.mjs output/video/roccovision-horizontal.mp4
 *   node pipelines/validate/validate.mjs --file=path.mp4 --width=1920 --height=1080
 *
 * Expected dimensions are inferred from the filename; pass --width/--height to
 * override. Unrecognised options are a hard error, not a silent default.
 *
 * Exits non-zero if any check fails, so CI can gate on it.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { loadTimeline, ROOT } from '../lib/load-timeline.mjs';

const run = promisify(execFile);
const argv = process.argv.slice(2);
const arg = (n, d) => {
  const hit = argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
};

/*
 * Argument handling is strict on purpose.
 *
 * This script used to read only `--file=`, and silently validated the default
 * vertical cut when handed a bare path. That is the worst possible failure
 * mode for a QA tool: it printed "19/19 checks passed" against a file nobody
 * asked about, while the file under test went unexamined. A validator that can
 * quietly check the wrong thing is worse than no validator, because it is
 * believed.
 *
 * So: a positional path works, and anything unrecognised is a hard error.
 */
const KNOWN = ['file', 'width', 'height'];
const unknown = argv.filter((a) => a.startsWith('--') && !KNOWN.includes(a.split('=')[0].slice(2)));
if (unknown.length) {
  console.error(`Unrecognised option(s): ${unknown.join(' ')}`);
  console.error(`Known options: ${KNOWN.map((k) => `--${k}=`).join(' ')}`);
  process.exit(2);
}

const positional = argv.filter((a) => !a.startsWith('--'));
if (positional.length > 1) {
  console.error(`Expected at most one file path, got ${positional.length}: ${positional.join(' ')}`);
  process.exit(2);
}

const FILE = path.resolve(
  ROOT,
  positional[0] ?? arg('file', 'output/video/roccovision-vertical.mp4'),
);
const SRT = path.join(ROOT, 'output/video/roccovision.srt');

/*
 * Expected dimensions follow the file unless stated. Hardcoded 1080x1920
 * defaults meant the horizontal cut could only ever be checked by remembering
 * to pass two extra flags - and forgetting them produced a pass, not a
 * warning.
 */
const landscape = /horizontal|landscape|16x9/i.test(path.basename(FILE));
const EXPECT_W = Number(arg('width', landscape ? '1920' : '1080'));
const EXPECT_H = Number(arg('height', landscape ? '1080' : '1920'));

const { totalDurationMs, buildSubtitleCues } = await loadTimeline();
const expectedSec = totalDurationMs() / 1000;

const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`);
};

/* ---------------- container & streams ---------------- */

let probe;
try {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-print_format', 'json',
    '-show_format', '-show_streams', FILE,
  ]);
  probe = JSON.parse(stdout);
} catch (e) {
  console.error(`Cannot probe ${FILE}: ${e.message}`);
  process.exit(1);
}

const video = probe.streams.find((s) => s.codec_type === 'video');
const audio = probe.streams.find((s) => s.codec_type === 'audio');
const duration = parseFloat(probe.format.duration);

check('video stream present', Boolean(video), video?.codec_name);
check('audio stream present', Boolean(audio), audio ? `${audio.codec_name} ${audio.channels}ch` : '');
check('codec is H.264', video?.codec_name === 'h264', video?.codec_name);
check('audio is AAC', audio?.codec_name === 'aac', audio?.codec_name);
check(
  'dimensions',
  video?.width === EXPECT_W && video?.height === EXPECT_H,
  `${video?.width}x${video?.height} (expected ${EXPECT_W}x${EXPECT_H})`,
);
check(
  'duration within the 45-60s brief',
  duration >= 45 && duration <= 60,
  `${duration.toFixed(2)}s`,
);
check(
  'duration matches the timeline',
  Math.abs(duration - expectedSec) < 1.0,
  `${duration.toFixed(2)}s vs timeline ${expectedSec.toFixed(2)}s`,
);
check('pixel format is yuv420p', video?.pix_fmt === 'yuv420p', video?.pix_fmt);
check(
  'faststart enabled',
  await hasFaststart(FILE),
  'moov atom before mdat',
);

/* ---------------- black / frozen frames ---------------- */

const blackOut = await ffmpegStderr([
  '-i', FILE,
  '-vf', 'blackdetect=d=0.4:pix_th=0.06',
  '-an', '-f', 'null', '-',
]);
const blackRanges = [...blackOut.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(
  (m) => ({ start: +m[1], end: +m[2] }),
);
// A dark fade at the very top or tail is intentional; black in the body is not.
const midBlack = blackRanges.filter((r) => r.start > 1.0 && r.end < duration - 1.0);
check(
  'no black frames in the body',
  midBlack.length === 0,
  midBlack.length ? midBlack.map((r) => `${r.start}-${r.end}s`).join(', ') : `${blackRanges.length} at head/tail`,
);

const freezeOut = await ffmpegStderr([
  '-i', FILE,
  '-vf', 'freezedetect=n=-55dB:d=1.4',
  '-an', '-f', 'null', '-',
]);
const freezes = [...freezeOut.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1]);
// The reveal deliberately holds on a frame, so a freeze there is expected.
const unexpectedFreezes = freezes.filter((t) => t < expectedSec - 7);
check(
  'no unintended frozen sequences',
  unexpectedFreezes.length === 0,
  unexpectedFreezes.length ? `at ${unexpectedFreezes.join(', ')}s` : 'reveal hold only',
);

/* ---------------- audio ---------------- */

const volOut = await ffmpegStderr(['-i', FILE, '-af', 'volumedetect', '-f', 'null', '-']);
const peak = parseFloat(volOut.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? '0');
const mean = parseFloat(volOut.match(/mean_volume: (-?[\d.]+) dB/)?.[1] ?? '-99');
check('audio does not clip', peak <= -0.5, `peak ${peak} dB`);
check('audio is audible', mean > -32, `mean ${mean} dB`);

const silenceOut = await ffmpegStderr([
  '-i', FILE,
  '-af', 'silencedetect=noise=-50dB:d=3.5',
  '-f', 'null', '-',
]);
const silences = [...silenceOut.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]);
check(
  'no long silent gaps',
  silences.length === 0,
  silences.length ? `from ${silences.join(', ')}s` : 'continuous bed',
);

/* ---------------- subtitles ---------------- */

const srt = await readFile(SRT, 'utf8').catch(() => '');
const cues = buildSubtitleCues();
const srtBlocks = srt.trim().split(/\n\n+/).filter(Boolean);
check('subtitle file exists', srt.length > 0, `${srtBlocks.length} cues`);
check('subtitle count matches the timeline', srtBlocks.length === cues.length,
  `${srtBlocks.length} vs ${cues.length}`);

const lastEnd = cues.at(-1)?.endMs ?? 0;
check(
  'subtitles end inside the film',
  lastEnd <= duration * 1000,
  `last cue ends ${(lastEnd / 1000).toFixed(2)}s, film is ${duration.toFixed(2)}s`,
);

let overlaps = 0;
for (let i = 1; i < cues.length; i++) {
  if (cues[i].startMs < cues[i - 1].endMs) overlaps++;
}
check('no overlapping subtitle cues', overlaps === 0, `${overlaps} overlaps`);

const tooLong = cues.filter((c) => c.text.length > 46);
check('subtitle lines are readable', tooLong.length === 0, `${tooLong.length} over 46 chars`);

/* ---------------- report ---------------- */

// One report per deliverable, so validating the 16:9 cut does not overwrite
// the 9:16 result.
const reportName = `output/reports/video-qa-${path.basename(FILE, '.mp4')}.json`;
const failed = results.filter((r) => !r.pass);
const report = {
  file: path.relative(ROOT, FILE),
  checkedAt: new Date().toISOString(),
  durationSeconds: duration,
  dimensions: `${video?.width}x${video?.height}`,
  sizeBytes: Number(probe.format.size),
  videoCodec: video?.codec_name,
  audioCodec: audio?.codec_name,
  passed: results.length - failed.length,
  failed: failed.length,
  results,
};

await mkdir(path.join(ROOT, 'output/reports'), { recursive: true });
await writeFile(
  path.join(ROOT, reportName),
  JSON.stringify(report, null, 2),
);

console.log(`\n${report.passed}/${results.length} checks passed.`);
console.log(`Report: ${reportName}`);
if (failed.length) process.exitCode = 1;

/* ---------------- helpers ---------------- */

async function ffmpegStderr(args) {
  try {
    const { stderr } = await run('ffmpeg', ['-hide_banner', ...args], {
      maxBuffer: 1024 * 1024 * 64,
    });
    return stderr;
  } catch (e) {
    return e.stderr ?? '';
  }
}

async function hasFaststart(file) {
  const buf = (await readFile(file)).subarray(0, 200000);
  const moov = buf.indexOf(Buffer.from('moov'));
  const mdat = buf.indexOf(Buffer.from('mdat'));
  return moov !== -1 && (mdat === -1 || moov < mdat);
}
