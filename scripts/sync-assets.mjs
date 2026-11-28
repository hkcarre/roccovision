#!/usr/bin/env node
/**
 * Copy the canonical imagery into the web app's public directory.
 *
 *   node scripts/sync-assets.mjs
 *
 * WHY THIS EXISTS
 *
 * A Next.js static export only serves files under `apps/web/public`, so the
 * three NASA textures have to be there at build time. They were committed
 * there as well as in `assets/imagery`, which meant the repository carried
 * two byte-identical copies of each: about 2.5 MB of duplication in a 5.5 MB
 * repository, or very nearly half of it.
 *
 * That is worse than it sounds. Two copies of a file are two files that can
 * disagree. Replace the night texture in `assets/` and the site keeps serving
 * the old one, with nothing to tell you - the kind of divergence this project
 * spent a lot of effort designing out of the timeline and then reintroduced
 * in its own asset directory.
 *
 * So: `assets/imagery` is the source of truth and the only copy in git. This
 * script puts it where the bundler needs it, and runs automatically before
 * `dev` and `build`. The destination is gitignored.
 *
 * It is a copy and not a symlink on purpose: symlinks need a developer-mode
 * toggle or elevation on Windows, and git's handling of them across platforms
 * is its own small misery. Copying 2.5 MB takes a few milliseconds.
 */
import { mkdir, readdir, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* source -> destination, both relative to the repository root. */
const PAIRS = [['assets/imagery', 'apps/web/public/imagery']];

let copied = 0;
let skipped = 0;

for (const [fromRel, toRel] of PAIRS) {
  const from = path.join(ROOT, fromRel);
  const to = path.join(ROOT, toRel);
  await mkdir(to, { recursive: true });

  let entries;
  try {
    entries = await readdir(from);
  } catch {
    console.error(
      `Missing ${fromRel}. The NASA imagery is committed, so this means an\n` +
        'incomplete checkout rather than something you need to download.',
    );
    process.exit(1);
  }

  for (const name of entries) {
    const src = path.join(from, name);
    if (!(await stat(src)).isFile()) continue;
    const dst = path.join(to, name);

    /* Skip when the destination already matches, so a watch-mode rebuild does
     * not rewrite 2.5 MB on every change and retrigger itself. Size and mtime
     * are enough here: these files change when a human replaces them, not
     * from concurrent writers. */
    try {
      const [a, b] = await Promise.all([stat(src), stat(dst)]);
      if (a.size === b.size && b.mtimeMs >= a.mtimeMs) {
        skipped++;
        continue;
      }
    } catch {
      /* destination absent - copy it */
    }

    await copyFile(src, dst);
    copied++;
  }
}

console.log(
  `assets: ${copied} copied, ${skipped} already current -> apps/web/public/imagery`,
);
