/**
 * Loads the TypeScript shared packages into the Node pipelines.
 *
 * The pipelines must consume the SAME timeline, geospatial path and
 * observation data as the website - duplicating any of it would let the film
 * and the site drift apart, which is exactly what this architecture exists to
 * prevent. esbuild (already present as a Vitest dependency) bundles the TS
 * entry point to a temporary ESM module which is then imported normally.
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const cache = new Map();

async function bundle(entry, name) {
  if (cache.has(name)) return cache.get(name);

  const dir = await mkdtemp(path.join(tmpdir(), 'rocco-bundle-'));
  const outfile = path.join(dir, `${name}.mjs`);

  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    logLevel: 'silent',
    loader: { '.json': 'json' },
  });

  const mod = await import(pathToFileURL(outfile).href);
  cache.set(name, mod);
  // The module is already in memory; the temp file can go.
  await rm(dir, { recursive: true, force: true }).catch(() => {});
  return mod;
}

export const loadTimeline = () =>
  bundle(path.join(ROOT, 'packages/timeline/index.ts'), 'timeline');

export const loadGeospatial = () =>
  bundle(path.join(ROOT, 'packages/geospatial/index.ts'), 'geospatial');

export const loadVision = () =>
  bundle(path.join(ROOT, 'packages/vision/index.ts'), 'vision');

export const loadCredits = () =>
  bundle(path.join(ROOT, 'packages/credits/index.ts'), 'credits');

export { ROOT };
