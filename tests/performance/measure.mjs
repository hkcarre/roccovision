#!/usr/bin/env node
/**
 * Measure real performance rather than assuming it.
 *
 *   node tests/performance/measure.mjs [http://localhost:4321]
 *
 * Captures LCP, CLS, FCP, TTFB, transfer weight and JS weight on a desktop
 * and a throttled mobile profile, and writes output/reports/performance.json.
 *
 * Exits non-zero if the landing experience misses its budget, so this can gate
 * a release.
 */
import { chromium, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const URL_BASE = process.argv[2] ?? 'http://localhost:4321';

/*
 * Budgets.
 *
 * `landingJsKb` covers ALL JavaScript the landing view pulls, three.js
 * included - the hero is the globe, so there is no honest way to call that
 * page lightweight. The first version of this check counted content-length
 * headers, which `serve` omits, reported "1 kB" and passed a 200 kB budget.
 * A check that cannot fail is worse than no check.
 *
 * 1600 kB is chosen to be meaningful rather than comfortable: the MapLibre
 * chunk alone is ~1010 kB, so this budget fails the moment the street-level
 * map stops being code-split out of the landing page. That is the regression
 * worth catching.
 */
const BUDGET = {
  lcpMs: 2500,
  cls: 0.1,
  landingJsKb: 1600,
};

const PROFILES = [
  { name: 'desktop', context: {}, cpuThrottle: 1, network: null },
  {
    name: 'mobile-throttled',
    context: devices['Pixel 7'],
    cpuThrottle: 4,
    // Roughly "Fast 3G".
    network: { downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8, latency: 150 },
  },
];

const results = [];

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });

for (const profile of PROFILES) {
  const context = await browser.newContext(profile.context);
  const page = await context.newPage();

  /*
   * Measure the actual response bodies, not the content-length header.
   * `serve` omits content-length on compressed responses, so the header-based
   * version reported "1 kB of JavaScript" and happily passed a 200 kB budget -
   * a check that cannot fail is worse than no check.
   */
  let transferBytes = 0;
  let jsBytes = 0;
  const pending = [];
  page.on('response', (res) => {
    const url = res.url();
    if (!url.startsWith(URL_BASE)) return;
    pending.push(
      res
        .body()
        .then((buf) => {
          transferBytes += buf.length;
          if (/\.js(\?|$)/.test(url)) jsBytes += buf.length;
        })
        .catch(() => {
          /* redirects and aborted requests have no body */
        }),
    );
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuThrottle });
  if (profile.network) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...profile.network });
  }

  await page.goto(URL_BASE, { waitUntil: 'load', timeout: 120_000 });

  // Give the LCP candidate and any late shift time to settle.
  await page.waitForTimeout(4000);

  const metrics = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const out = { lcp: 0, cls: 0, fcp: 0, ttfb: 0 };

        const nav = performance.getEntriesByType('navigation')[0];
        if (nav) out.ttfb = nav.responseStart;

        const fcp = performance.getEntriesByName('first-contentful-paint')[0];
        if (fcp) out.fcp = fcp.startTime;

        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) out.lcp = Math.max(out.lcp, e.startTime);
          }).observe({ type: 'largest-contentful-paint', buffered: true });

          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (!e.hadRecentInput) out.cls += e.value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {
          /* unsupported */
        }

        setTimeout(() => resolve(out), 1200);
      }),
  );

  await Promise.all(pending);

  // GPU/memory sanity: the JS heap after the globe has been running.
  const heap = await page.evaluate(
    () => performance.memory ? performance.memory.usedJSHeapSize : 0,
  );

  results.push({
    profile: profile.name,
    lcpMs: Math.round(metrics.lcp),
    fcpMs: Math.round(metrics.fcp),
    ttfbMs: Math.round(metrics.ttfb),
    cls: Number(metrics.cls.toFixed(4)),
    transferKb: Math.round(transferBytes / 1024),
    jsKb: Math.round(jsBytes / 1024),
    jsHeapMb: Number((heap / 1024 / 1024).toFixed(1)),
  });

  await context.close();
}

await browser.close();

/* ---- report ---- */

const desktop = results.find((r) => r.profile === 'desktop');
const checks = [
  ['LCP under 2.5s (desktop)', desktop.lcpMs <= BUDGET.lcpMs, `${desktop.lcpMs} ms`],
  ['CLS under 0.1 (desktop)', desktop.cls <= BUDGET.cls, String(desktop.cls)],
  [
    'Landing JS under 1600 kB (MapLibre stays split)',
    desktop.jsKb <= BUDGET.landingJsKb,
    `${desktop.jsKb} kB`,
  ],
];

console.log('\nPerformance\n');
for (const r of results) {
  console.log(`  ${r.profile}`);
  console.log(`    LCP ${r.lcpMs} ms   FCP ${r.fcpMs} ms   TTFB ${r.ttfbMs} ms   CLS ${r.cls}`);
  console.log(`    transfer ${r.transferKb} kB   JS ${r.jsKb} kB   heap ${r.jsHeapMb} MB\n`);
}

let failed = 0;
console.log('Budget');
for (const [label, ok, detail] of checks) {
  if (!ok) failed++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(34)} ${detail}`);
}

await mkdir(path.join(ROOT, 'output/reports'), { recursive: true });
await writeFile(
  path.join(ROOT, 'output/reports/performance.json'),
  JSON.stringify({ measuredAt: new Date().toISOString(), budget: BUDGET, results, checks }, null, 2),
);

console.log(`\nReport: output/reports/performance.json`);
process.exitCode = failed === 0 ? 0 : 1;
