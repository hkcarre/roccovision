#!/usr/bin/env node
/**
 * One-shot project setup and end-to-end build.
 *
 *   node scripts/setup.mjs            full run
 *   node scripts/setup.mjs --no-video skip the slow frame capture
 *
 * Stages, in order:
 *   1. verify assets and tools
 *   2. inspect the source footage -> manifest, contact sheet, key frames
 *   3. generate subtitles from the shared timeline
 *   4. synthesise narration and score
 *   5. build the static site
 *   6. capture frames and encode the film
 *   7. validate the film
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skipVideo = process.argv.includes('--no-video');

const sh = (cmd, args, cwd = ROOT) =>
  new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    p.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} -> exit ${code}`)),
    );
  });

const stage = (n, title) => console.log(`\n${'='.repeat(62)}\n  ${n}. ${title}\n${'='.repeat(62)}`);

try {
  stage(1, 'Verify assets and tools');
  await sh('node', ['scripts/verify-assets.mjs']);

  stage(2, 'Inspect source footage');
  await sh('node', ['pipelines/inspect/inspect.mjs']);

  stage(3, 'Generate subtitles from the shared timeline');
  await sh('node', ['pipelines/narration/subtitles.mjs']);

  stage(4, 'Synthesise narration and score');
  await sh('node', ['pipelines/narration/synthesize.mjs']);

  stage(5, 'Build the static site');
  await sh('pnpm', ['--filter', '@roccovision/web', 'build']);

  if (skipVideo) {
    console.log('\nSkipping video render (--no-video).');
  } else {
    stage(6, 'Render the film');
    console.log('Serving the static export on :4321 for capture...');
    const server = spawn('npx', ['serve', 'apps/web/out', '-l', '4321', '--no-clipboard'], {
      cwd: ROOT,
      stdio: 'ignore',
      shell: process.platform === 'win32',
      detached: false,
    });
    try {
      await waitForServer('http://localhost:4321', 60_000);
      await sh('node', ['pipelines/render/capture.mjs', '--url=http://localhost:4321/render']);
      await sh('node', ['pipelines/render/encode.mjs']);
      stage(7, 'Validate the film');
      await sh('node', ['pipelines/validate/validate.mjs']);
    } finally {
      server.kill();
    }
  }

  console.log('\nDone.\n  Site : apps/web/out\n  Film : output/video/\n');
} catch (e) {
  console.error(`\nSetup failed: ${e.message}\n`);
  process.exitCode = 1;
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not start at ${url}`);
}
