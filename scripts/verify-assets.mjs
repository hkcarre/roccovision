#!/usr/bin/env node
/**
 * Pre-flight: confirm every asset and tool the build needs is actually here.
 *
 *   node scripts/verify-assets.mjs
 *
 * Exits non-zero on a missing required item, so CI can gate on it.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
const line = (ok, label, detail, required) => {
  if (!ok && required) failures++;
  const tag = ok ? ' ok ' : required ? 'MISS' : 'warn';
  console.log(`[${tag}] ${label.padEnd(42)} ${detail ?? ''}`);
};

const FILES = [
  ['assets/source/rocco-original.mp4', true, 'no footage - run `pnpm placeholder`'],
  ['assets/source/rocco-photo-1.jpg', false, 'hero portrait'],
  ['assets/source/rocco-photo-2.jpg', false, 'dossier portrait'],
  ['assets/imagery/earth-blue-marble.jpg', true, 'NASA day texture'],
  ['assets/imagery/earth-night.jpg', true, 'NASA night lights'],
  ['assets/imagery/earth-topology.png', true, 'relief bump map'],
  ['apps/web/public/media/rocco-original.mp4', true, 'not published - run `pnpm placeholder`'],
  ['apps/web/public/imagery/earth-blue-marble.jpg', true, 'globe texture served by the site'],
  ['apps/web/public/posters/rocco-poster.jpg', true, 'video poster / OG image'],
  ['packages/timeline/scenes.ts', true, 'the single source of truth'],
  ['packages/credits/sources.json', true, 'licence registry'],
];

console.log('\nAssets');
for (const [rel, required, note] of FILES) {
  try {
    const s = await stat(path.join(ROOT, rel));
    line(true, rel, `${(s.size / 1024).toFixed(0)} KB`, required);
  } catch {
    line(false, rel, note, required);
  }
}

/*
 * A missing source clip is the first thing a fresh clone hits, and "MISS" on
 * its own sends people looking for a download that does not exist. The footage
 * is not redistributable, so there is nothing to fetch - there is a generator
 * instead. Say so here, at the moment it matters, rather than in a README
 * nobody is reading right now.
 */
try {
  await stat(path.join(ROOT, 'assets/source/rocco-original.mp4'));
} catch {
  console.log(
    '\n  No source footage. That is expected on a public clone - the filmed\n' +
      '  material is not redistributable, so there is nothing to download.\n' +
      '  To build everything anyway:\n\n' +
      '    pnpm placeholder      draws a stand-in clip with the same contract\n',
  );
}

console.log('\nTools');
const TOOLS = [
  ['node', ['-v'], true],
  ['pnpm', ['-v'], true],
  ['ffmpeg', ['-version'], true],
  ['ffprobe', ['-version'], true],
];
for (const [cmd, args, required] of TOOLS) {
  try {
    // On Windows, pnpm and npx resolve through .cmd shims, which execFile
    // will not find without a shell.
    const { stdout } = await run(cmd, args, { shell: process.platform === 'win32' });
    line(true, cmd, stdout.split('\n')[0].slice(0, 46), required);
  } catch {
    line(false, cmd, 'not on PATH', required);
  }
}

// Optional: a local Chrome for frame capture and E2E.
try {
  const { chromium } = await import('playwright');
  const b = await chromium.launch({ channel: 'chrome' });
  const version = b.version();
  await b.close();
  line(true, 'chrome (via playwright)', version, false);
} catch {
  line(false, 'chrome (via playwright)', 'needed only for video render + E2E', false);
}

console.log('\nOptional');
try {
  await run('ollama', ['list']);
  line(true, 'ollama', 'local vision model available', false);
} catch {
  line(
    false,
    'ollama',
    'not installed - observations were produced by multimodal review instead',
    false,
  );
}

console.log(
  failures === 0
    ? '\nAll required assets and tools present.\n'
    : `\n${failures} required item(s) missing.\n`,
);
process.exitCode = failures === 0 ? 0 : 1;
