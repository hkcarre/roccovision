#!/usr/bin/env node
/**
 * Visual QA helper: screenshot the running site at chosen timestamps.
 *
 *   node scripts/shoot.mjs <url> <outDir> [--vertical] [--ms 0,7000,15000]
 *
 * Uses the locally installed Chrome (channel: chrome) so no browser download
 * is required. Shots land in output/reports/shots by default.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const url = process.argv[2] ?? 'http://localhost:4321';
const outDir = process.argv[3] ?? 'output/reports/shots';
const vertical = process.argv.includes('--vertical');
const msArg = process.argv.find((a) => a.startsWith('--ms='));
const stamps = msArg ? msArg.slice(5).split(',').map(Number) : null;

const viewport = vertical ? { width: 540, height: 960 } : { width: 1440, height: 900 };

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });

page.on('console', (m) => {
  if (m.type() === 'error') console.log('  [console error]', m.text().slice(0, 180));
});
page.on('pageerror', (e) => console.log('  [page error]', String(e).slice(0, 180)));

await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });

if (stamps) {
  await page.waitForFunction(() => window.__roccoRender?.ready === true, { timeout: 30000 });
  for (const ms of stamps) {
    await page.evaluate((m) => {
      window.__roccoRender.ms = m;
    }, ms);
    await page.waitForTimeout(1400);
    const file = path.join(outDir, `t-${String(ms).padStart(6, '0')}.png`);
    await page.screenshot({ path: file });
    console.log('shot', file);
  }
} else {
  await page.waitForTimeout(3500);
  const file = path.join(outDir, vertical ? 'landing-mobile.png' : 'landing.png');
  await page.screenshot({ path: file });
  console.log('shot', file);
}

await browser.close();
