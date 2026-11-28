#!/usr/bin/env node
/**
 * Narration + original score.
 *
 * VOICE: Windows SAPI 5, "Microsoft Hazel Desktop" (en-GB). Chosen over Piper
 * because it needs no model download and no separate voice-model licence
 * review - it is a component of the operating system already licensed on the
 * build machine. The deadpan British read also happens to suit a mission
 * briefing about a very small dog. See docs/LICENSING.md.
 *
 * SCORE: synthesised from first principles with FFmpeg oscillators and noise.
 * Nothing is sampled and no third-party music is used, so there is no music
 * licence to clear anywhere in this project.
 *
 *   node pipelines/narration/synthesize.mjs
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { loadTimeline, ROOT } from '../lib/load-timeline.mjs';

const run = promisify(execFile);
const OUT = path.join(ROOT, 'assets/audio');
const VOICE = 'Microsoft Hazel Desktop';

const { SCENES, sceneStartMs, totalDurationMs } = await loadTimeline();
const TOTAL_S = totalDurationMs(SCENES) / 1000;

await mkdir(OUT, { recursive: true });

/* ------------------------------------------------------------------ */
/* 1. Narration                                                        */
/* ------------------------------------------------------------------ */

async function speak(text, outFile, rate = -1) {
  // The text is passed through a temp file, never interpolated into the
  // command line, so punctuation and quotes cannot break the invocation.
  const txt = outFile.replace(/\.wav$/, '.txt');
  await writeFile(txt, text, 'utf8');

  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$text = [System.IO.File]::ReadAllText('${txt.replace(/\\/g, '\\\\')}')
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try { $s.SelectVoice('${VOICE}') } catch { }
$s.Rate = ${rate}
$s.Volume = 100
$s.SetOutputToWaveFile('${outFile.replace(/\\/g, '\\\\')}')
$s.Speak($text)
$s.SetOutputToNull()
$s.Dispose()
`;
  await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    maxBuffer: 1024 * 1024 * 8,
  });
  await rm(txt, { force: true });
}

async function durationOf(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1',
    file,
  ]);
  return parseFloat(stdout.trim());
}

const lines = [];
for (const scene of SCENES) {
  if (!scene.narration) continue;
  const file = path.join(OUT, `vo-${scene.id}.wav`);
  await speak(scene.narration, file);
  const dur = await durationOf(file);
  const startMs = sceneStartMs(scene.id, SCENES);
  // Lead the line in slightly after the scene opens so titles land first.
  const delayMs = startMs + 420;
  lines.push({ id: scene.id, file, dur, delayMs });

  const overflow = (delayMs + dur * 1000 - (startMs + scene.durationMs)) / 1000;
  console.log(
    `  vo-${scene.id.padEnd(14)} ${dur.toFixed(2)}s @ ${(delayMs / 1000).toFixed(2)}s` +
      (overflow > 0 ? `  WARNING overruns scene by ${overflow.toFixed(2)}s` : ''),
  );
}

/* ------------------------------------------------------------------ */
/* 2. Score                                                            */
/* ------------------------------------------------------------------ */

/**
 * Builds a piecewise-linear FFmpeg volume expression from the per-scene
 * intensity values, so the music swells and falls exactly with the picture.
 */
function intensityExpr(scale = 1, floor = 0) {
  const points = [];
  let acc = 0;
  for (const s of SCENES) {
    const start = acc / 1000;
    const end = (acc + s.durationMs) / 1000;
    points.push({ start, end, v: floor + (s.intensity ?? 0.5) * scale });
    acc += s.durationMs;
  }
  // Nested if() chain: if(lt(t,end0),v0, if(lt(t,end1),v1, ...))
  let expr = String(points.at(-1).v.toFixed(3));
  for (let i = points.length - 2; i >= 0; i--) {
    expr = `if(lt(t,${points[i].end.toFixed(2)}),${points[i].v.toFixed(3)},${expr})`;
  }
  return expr;
}

const scoreFile = path.join(OUT, 'score.wav');
const envelope = intensityExpr(1, 0);

// Scene boundaries where a transition lands, used to place impacts.
const impacts = [];
{
  let acc = 0;
  for (const s of SCENES) {
    if (s.transition && s.transition !== 'none') impacts.push(acc / 1000);
    acc += s.durationMs;
  }
}
// An impact is a short exponential decay: sum of decaying bursts.
const impactExpr = impacts
  .map((t) => `exp(-6*max(0,t-${t.toFixed(2)}))*between(t,${t.toFixed(2)},${(t + 2).toFixed(2)})`)
  .join('+') || '0';

const scoreFilter = [
  // Detuned sub drone - the "weight" of the planet.
  `sine=frequency=55:duration=${TOTAL_S}:sample_rate=48000[d1]`,
  `sine=frequency=55.35:duration=${TOTAL_S}:sample_rate=48000[d2]`,
  // A fifth above, entering as we approach Earth.
  `sine=frequency=82.4:duration=${TOTAL_S}:sample_rate=48000[d3]`,
  // Beacon pulse: a 2-second heartbeat under the orbital scenes.
  `sine=frequency=220:duration=${TOTAL_S}:sample_rate=48000[p0]`,
  // Air: filtered noise that grows with the descent.
  `anoisesrc=duration=${TOTAL_S}:color=brown:sample_rate=48000:amplitude=0.5[n0]`,

  `[d1]volume=0.5[d1v]`,
  `[d2]volume=0.42[d2v]`,
  `[d1v][d2v]amix=inputs=2:normalize=0[drone]`,
  `[drone]volume=volume='${envelope}*0.85+0.12':eval=frame[droneA]`,

  `[d3]volume=volume='max(0,min(1,(t-6)/5))*0.22':eval=frame[fifth]`,

  // Gate the pulse into short blips, fading out once we are on the ground.
  `[p0]volume=volume='exp(-9*mod(t,2))*0.3*max(0,1-max(0,t-15)/6)':eval=frame[pulse]`,

  `[n0]lowpass=f=1200,highpass=f=60[nf]`,
  `[nf]volume=volume='${envelope}*0.3':eval=frame[air]`,

  // Impacts on transitions.
  `sine=frequency=70:duration=${TOTAL_S}:sample_rate=48000[i0]`,
  `[i0]volume=volume='(${impactExpr})*0.65':eval=frame[impact]`,

  `[droneA][fifth][pulse][air][impact]amix=inputs=5:normalize=0,` +
    `alimiter=limit=0.82,aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo[score]`,
].join(';');

await run('ffmpeg', [
  '-v', 'error', '-y',
  '-filter_complex', scoreFilter,
  '-map', '[score]',
  '-t', String(TOTAL_S),
  scoreFile,
]);
console.log(`  score.wav      ${TOTAL_S.toFixed(2)}s`);

/* ------------------------------------------------------------------ */
/* 3. Mix narration over the score                                     */
/* ------------------------------------------------------------------ */

const mixFile = path.join(OUT, 'mix.wav');
const inputs = ['-i', scoreFile, ...lines.flatMap((l) => ['-i', l.file])];

const voLabels = lines.map((_, i) => `[v${i}]`).join('');
const voFilters = lines
  .map(
    (l, i) =>
      `[${i + 1}:a]adelay=${Math.round(l.delayMs)}|${Math.round(l.delayMs)},` +
      `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=1.9[v${i}]`,
  )
  .join(';');

// Duck the score under the voice so the narration always wins.
const mixFilter = [
  voFilters,
  `${voLabels}amix=inputs=${lines.length}:normalize=0[vo]`,
  `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[sc]`,
  `[sc][vo]sidechaincompress=threshold=0.045:ratio=7:attack=12:release=420[ducked]`,
  `[ducked][vo]amix=inputs=2:normalize=0,` +
    `alimiter=limit=0.94,loudnorm=I=-16:TP=-1.5:LRA=11,` +
    `aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo[out]`,
].join(';');

await run(
  'ffmpeg',
  ['-v', 'error', '-y', ...inputs, '-filter_complex', mixFilter, '-map', '[out]', '-t', String(TOTAL_S), mixFile],
  { maxBuffer: 1024 * 1024 * 16 },
);

const mixDur = await durationOf(mixFile);
console.log(`  mix.wav        ${mixDur.toFixed(2)}s  (target ${TOTAL_S.toFixed(2)}s)`);
console.log('\nNarration and score ready in assets/audio/');
