#!/usr/bin/env node
/**
 * Build a shareable, licence-clean copy of this repository.
 *
 *   node scripts/public-mirror.mjs
 *   node scripts/public-mirror.mjs --out=../roccovision-public
 *
 * WHAT THIS IS FOR
 *
 * The filmed material in this project is not redistributable, and the
 * narration is text-to-speech output rather than something original. Neither
 * can go into a public repository. Everything else - the geodesy, the globe,
 * the descent, the timeline, the score, the pipelines, the tests - is ours and
 * is worth sharing.
 *
 * WHY A FRESH TREE AND NOT A HISTORY REWRITE
 *
 * Removing files from the history of this repository with filter-repo would
 * rewrite every commit, and the old objects would stay reachable by SHA in any
 * clone and in GitHub's cache. A rewrite that leaves the material recoverable
 * is worse than useless: it looks like remediation and is not.
 *
 * So this copies the files that may be shared into a new directory and makes
 * ONE commit. There is no history to mine, because there is no history. The
 * private repository keeps its own, untouched.
 *
 * WHAT IS LEFT OUT, AND WHY EACH ONE
 *
 *   assets/source/              the filmed footage and photographs
 *   assets/generated/           frames cut from that footage
 *   apps/web/public/media/rocco-*      the same material, as served
 *   apps/web/public/posters/rocco-*    a poster frame of it
 *   apps/web/public/media/roccovision-mix.*   contains the TTS narration
 *   output/                     renders, thumbnails and reports. The reports
 *                               also embed absolute paths from the build
 *                               machine, which is a privacy leak of a dull
 *                               but real kind
 *   apps/web/tsconfig.tsbuildinfo      a build artefact that should never
 *                               have been tracked
 *   docs/LINKEDIN-POST.md, docs/LAUNCH.md   personal marketing drafts; no use
 *                               to anyone wanting to build on this
 *
 * Nothing is excluded for being embarrassing. REPORT.md ships, including the
 * four rounds where the narration was silently missing from the mix, because
 * that is the most useful thing in the repository for anyone building a
 * similar pipeline.
 */
import { mkdir, readFile, writeFile, copyFile, rm, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const OUT = path.resolve(ROOT, arg('out', '../roccovision-3d-public'));

/* Prefix match, so a directory name covers everything under it. */
const EXCLUDE_PREFIX = [
  'assets/source/',
  'assets/generated/',
  'output/',
  'apps/web/public/media/rocco-',
  'apps/web/public/posters/rocco-',
  'apps/web/public/media/roccovision-mix.',
];
const EXCLUDE_EXACT = new Set([
  'apps/web/tsconfig.tsbuildinfo',
  'docs/LINKEDIN-POST.md',
  'docs/LAUNCH.md',
  'LICENSE',
  'README.md',
]);

const excluded = (rel) =>
  EXCLUDE_EXACT.has(rel) || EXCLUDE_PREFIX.some((p) => rel.startsWith(p));

/* ------------------------------------------------------------------ *
 * Copy
 * ------------------------------------------------------------------ */

const { stdout } = await run('git', ['ls-files'], { cwd: ROOT, maxBuffer: 1024 * 1024 * 8 });
const tracked = stdout.split('\n').map((s) => s.trim()).filter(Boolean);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const kept = [];
const dropped = [];
for (const rel of tracked) {
  if (excluded(rel)) {
    dropped.push(rel);
    continue;
  }
  const to = path.join(OUT, rel);
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(path.join(ROOT, rel), to);
  kept.push(rel);
}

/* Assert the thing this script exists to guarantee. A typo in a prefix above
 * would silently publish the footage, and the whole point of the script is
 * that it cannot. */
const LEAK = [/assets\/source\//, /rocco-original\.mp4/, /rocco-photo/, /rocco-hero/,
  /rocco-dossier/, /rocco-extra/, /rocco-poster/, /roccovision-mix\./, /^output\//];
const leaked = kept.filter((f) => LEAK.some((re) => re.test(f)));
if (leaked.length) {
  throw new Error(
    'Refusing to continue - these would have been published:\n  ' + leaked.join('\n  '),
  );
}

/* ------------------------------------------------------------------ *
 * LICENCE
 * ------------------------------------------------------------------ */

/*
 * Pure MIT, with nothing appended.
 *
 * The private repository's LICENSE has three extra paragraphs covering the
 * footage, OpenStreetMap and NASA. Those paragraphs are why GitHub reports
 * that repository's licence as "other" rather than MIT - its detector matches
 * the file against known licence texts and gives up on any addition.
 *
 * Since the footage is not in this mirror, the carve-out it needed is gone,
 * and the remaining attributions are obligations about third-party material
 * rather than terms on ours. Those belong in NOTICE.md. The result is a
 * licence GitHub recognises, which matters: a repository offered for
 * experimentation should say MIT on the tin, not "View license".
 */
const YEAR = new Date().getFullYear();
await writeFile(
  path.join(OUT, 'LICENSE'),
  `MIT License

Copyright (c) ${YEAR} RoccoVision 3D contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
);

await writeFile(
  path.join(OUT, 'NOTICE.md'),
  `# Third-party material

The MIT licence in \`LICENSE\` covers this project's own code. The material
below belongs to other people, on their terms.

## Bundled in this repository

| Material | Source | Terms |
|---|---|---|
| \`assets/imagery/earth-blue-marble.jpg\` | NASA Earth Observatory, Blue Marble Next Generation | Public domain |
| \`assets/imagery/earth-night.jpg\` | NASA Earth Observatory, Black Marble | Public domain |
| \`assets/imagery/earth-topology.png\` | NASA Earth Observatory elevation data | Public domain |

NASA does not endorse this project. Public-domain status does not extend to
the NASA name or logo, neither of which is used here.

## Fetched at run time

| Material | Source | Terms |
|---|---|---|
| Vector map tiles | [OpenFreeMap](https://openfreemap.org) | BSD-2-Clause (software), tiles served without registration |
| Tile schema | [OpenMapTiles](https://openmaptiles.org) | BSD-3-Clause |
| Map data | OpenStreetMap contributors | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) |

The application displays the required attribution for all three. If you fork
this, keep it: ODbL attribution is a licence condition, not a courtesy.

## Not included

The filmed footage and photographs of Rocco are not in this repository and are
not licensed for redistribution. \`pnpm placeholder\` draws a stand-in with the
same technical contract so the pipeline runs without them. See
[\`docs/LICENSING.md\`](docs/LICENSING.md) for the full per-dependency registry.
`,
);

/* ------------------------------------------------------------------ *
 * README
 * ------------------------------------------------------------------ */

/*
 * Kept as a template file rather than a string in this script, because it is
 * the single most important file in the mirror and it deserves to be edited
 * as prose with syntax highlighting, not as an escaped heredoc.
 *
 * The private README documents a build that has the footage. This one has to
 * answer a different question - "what do I get, and what do I run" - for
 * someone who has never seen the project and does not have the material.
 */
await copyFile(
  path.join(ROOT, 'scripts/templates/README-public.md'),
  path.join(OUT, 'README.md'),
);

/* ------------------------------------------------------------------ *
 * .gitignore - belt and braces
 * ------------------------------------------------------------------ */

/*
 * The source directories are ignored in the mirror even though they are empty
 * in it. Someone who drops their own footage in to try the pipeline, then
 * commits, should not publish it by accident - and the most likely person to
 * do that is whoever cloned this to experiment.
 */
const gi = await readFile(path.join(ROOT, '.gitignore'), 'utf8');
await writeFile(
  path.join(OUT, '.gitignore'),
  gi +
    `
# ---- public mirror -------------------------------------------------
# Footage is not redistributable. If you add your own, it stays yours:
# these paths are ignored so a stray \`git add -A\` cannot publish it.
assets/source/
assets/generated/
apps/web/public/media/rocco-*
apps/web/public/posters/rocco-*
apps/web/public/media/roccovision-mix.*
output/
`,
);

/* ------------------------------------------------------------------ *
 * Report
 * ------------------------------------------------------------------ */

let bytes = 0;
for (const rel of kept) bytes += (await stat(path.join(OUT, rel))).size;

console.log(
  `\nMirror written to ${OUT}\n` +
    `  kept     ${String(kept.length).padStart(4)} files  (${(bytes / 1024 / 1024).toFixed(1)} MB)\n` +
    `  excluded ${String(dropped.length).padStart(4)} files\n` +
    `  added    LICENSE (plain MIT), NOTICE.md, .gitignore, README.md\n`,
);
console.log('Excluded:');
for (const d of dropped) console.log(`  - ${d}`);
console.log(
  `\nNot a git repository yet, and nothing has been pushed. To finish:\n` +
    `  cd ${OUT}\n` +
    `  git init -b main && git add -A && git commit -m "RoccoVision 3D"\n`,
);
