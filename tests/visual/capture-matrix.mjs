#!/usr/bin/env node
/**
 * Visual QA matrix.
 *
 * Screenshots the landing page and each scene across viewport sizes and
 * preference combinations, so layout regressions are caught by looking rather
 * than by hoping.
 *
 *   node tests/visual/capture-matrix.mjs [http://localhost:4321]
 *
 * Output: output/reports/visual/<case>/<shot>.png plus a contact sheet per case.
 */
import { chromium, devices } from 'playwright';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.argv[2] ?? 'http://localhost:4321';
const OUT = path.join(ROOT, 'output/reports/visual');

// One timestamp per scene, taken a little after each title lands.
const SCENE_STAMPS = [2200, 10500, 18500, 27000, 40000, 51000];

const CASES = [
  { id: 'desktop', viewport: { width: 1440, height: 900 }, media: {} },
  { id: 'laptop', viewport: { width: 1280, height: 800 }, media: {} },
  { id: 'tablet', viewport: { width: 834, height: 1112 }, media: {} },
  { id: 'phone', ...devices['Pixel 7'], media: {} },
  { id: 'phone-small', viewport: { width: 360, height: 740 }, isMobile: true, media: {} },
  {
    id: 'reduced-motion',
    viewport: { width: 1440, height: 900 },
    media: { reducedMotion: 'reduce' },
  },
  { id: 'vertical-film', viewport: { width: 540, height: 960 }, media: {} },
];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });
const problems = [];

for (const c of CASES) {
  const { id, media, ...contextOptions } = c;
  const dir = path.join(OUT, id);
  await mkdir(dir, { recursive: true });

  const context = await browser.newContext({ ...contextOptions, deviceScaleFactor: 1 });
  const page = await context.newPage();
  if (media.reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });

  page.on('pageerror', (e) => problems.push(`${id}: ${String(e).slice(0, 140)}`));

  /* ---- landing page ---- */
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(dir, '00-landing.png') });

  // Scroll through the long-form sections.
  const sections = ['#film', '#credits'];
  for (const [i, sel] of sections.entries()) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(dir, `0${i + 1}-${sel.slice(1)}.png`) });
  }

  // Horizontal overflow is the classic responsive failure; check for it.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 2) problems.push(`${id}: horizontal overflow of ${overflow}px on the landing page`);

  /* ---- each scene of the film ---- */
  await page.goto(`${BASE}/render`, { waitUntil: 'networkidle', timeout: 90_000 });
  await page.waitForFunction(() => window.__roccoRender?.ready === true, { timeout: 60_000 });
  await page.waitForTimeout(2500);

  for (const [i, ms] of SCENE_STAMPS.entries()) {
    await page.evaluate((m) => {
      window.__roccoRender.ms = m;
    }, ms);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(dir, `1${i}-scene-${i + 1}.png`) });
  }

  await context.close();

  /* ---- contact sheet ---- */
  const shots = (await readdir(dir)).filter((f) => f.endsWith('.png')).sort();
  const inputs = shots.flatMap((f) => ['-i', path.join(dir, f)]);
  const filter =
    shots.map((_, i) => `[${i}:v]scale=240:-1,pad=250:iw*2:5:5:color=#1a1a1a[s${i}]`).join(';') +
    ';' +
    shots.map((_, i) => `[s${i}]`).join('') +
    `hstack=inputs=${shots.length}`;
  try {
    await run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filter,
      '-frames:v', '1', path.join(OUT, `sheet-${id}.png`)]);
  } catch {
    // A contact sheet is a convenience; the individual shots are the record.
  }

  console.log(`${id.padEnd(16)} ${shots.length} shots`);
}

await browser.close();

if (problems.length) {
  console.log('\nProblems:');
  for (const p of [...new Set(problems)]) console.log('  ' + p);
  process.exitCode = 1;
} else {
  console.log('\nNo page errors and no horizontal overflow in any viewport.');
}
console.log(`\nShots: output/reports/visual/`);
