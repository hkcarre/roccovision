#!/usr/bin/env node
/**
 * Deterministic frame capture.
 *
 * Playwright loads /render - the same React tree the website ships - sets an
 * exact timestamp on `window.__roccoRender.ms`, waits for the scene to
 * settle, and screenshots. The exported film is therefore a recording of the
 * real product, not a parallel re-implementation of it.
 *
 *   node pipelines/render/capture.mjs [--url http://localhost:4321/render]
 *                                     [--fps 30] [--width 1080] [--height 1920]
 *                                     [--out output/frames/vertical]
 *                                     [--from 0] [--to 54000]
 *
 * Uses the locally installed Chrome (channel: chrome), so no Chromium
 * download is required.
 */
import { chromium } from 'playwright';
import { mkdir, rm, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadTimeline, ROOT } from '../lib/load-timeline.mjs';

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : fallback;
};

const URL_BASE = arg('url', 'http://localhost:4321/render');
const FPS = Number(arg('fps', '30'));
const WIDTH = Number(arg('width', '1080'));
const HEIGHT = Number(arg('height', '1920'));
const OUT = path.resolve(ROOT, arg('out', 'output/frames/vertical'));
const SETTLE = Number(arg('settle', '90'));

const { totalDurationMs } = await loadTimeline();
const TOTAL = Number(arg('to', String(totalDurationMs())));
const FROM = Number(arg('from', '0'));

const frameCount = Math.round(((TOTAL - FROM) / 1000) * FPS);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

/*
 * A sentinel so nothing downstream can mistake a half-finished run for a
 * finished one. Waiting on "1620 files exist" is not enough: the previous
 * run's frames are still on disk while this one starts up, and an encode
 * kicked off in that window silently produces a film from the old capture.
 * The file is written only after every frame lands.
 */
const DONE_MARKER = path.join(OUT, 'CAPTURE_COMPLETE');

console.log(
  `Capturing ${frameCount} frames at ${WIDTH}x${HEIGHT} ${FPS}fps from ${URL_BASE}`,
);

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-webgpu',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
  ],
});

const page = await browser.newPage({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});

const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

await page.goto(URL_BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForFunction(() => window.__roccoRender?.ready === true, { timeout: 60000 });

// Let textures, the video element and the first WebGL frame land.
await page.waitForFunction(
  () => {
    const v = document.querySelector('video');
    return !v || v.readyState >= 2;
  },
  { timeout: 60000 },
);
await page.waitForTimeout(2500);

const started = Date.now();

for (let i = 0; i < frameCount; i++) {
  const ms = FROM + (i / FPS) * 1000;

  await page.evaluate(async (m) => {
    window.__roccoRender.ms = m;
    // Give React a frame to commit, then settle any media seek.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const v = document.querySelector('video');
    if (v && !v.paused) v.pause();
    if (v && v.readyState >= 1 && v.seeking) {
      await new Promise((resolve) => {
        const done = () => {
          v.removeEventListener('seeked', done);
          resolve();
        };
        v.addEventListener('seeked', done);
        setTimeout(done, 400);
      });
    }
  }, ms);

  await page.waitForTimeout(SETTLE);

  await page.screenshot({
    path: path.join(OUT, `f${String(i).padStart(5, '0')}.jpg`),
    type: 'jpeg',
    quality: 94,
  });

  if (i % 60 === 0 || i === frameCount - 1) {
    const pct = ((i + 1) / frameCount) * 100;
    const rate = (i + 1) / ((Date.now() - started) / 1000);
    const eta = (frameCount - i - 1) / Math.max(rate, 0.01);
    process.stdout.write(
      `  ${pct.toFixed(1).padStart(5)}%  frame ${i + 1}/${frameCount}  ` +
        `${rate.toFixed(1)} fps  eta ${Math.round(eta)}s\n`,
    );
  }
}

await browser.close();

const written = (await readdir(OUT)).filter((f) => f.endsWith('.jpg')).length;
console.log(`\nCaptured ${written} frames into ${path.relative(ROOT, OUT)}`);
if (written !== frameCount) {
  console.error(`WARNING: expected ${frameCount} frames, found ${written}`);
  process.exitCode = 1;
} else {
  await writeFile(
    DONE_MARKER,
    JSON.stringify({ frames: written, fps: FPS, width: WIDTH, height: HEIGHT, at: new Date().toISOString() }, null, 2),
  );
}
if (errors.length) {
  console.error(`\n${errors.length} page error(s) during capture:`);
  for (const e of [...new Set(errors)].slice(0, 5)) console.error('  ', e);
}
