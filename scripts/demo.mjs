#!/usr/bin/env node
/**
 * The one command a fresh clone runs.
 *
 *   pnpm demo              site + audio (about a minute)
 *   pnpm demo --video      also render the film (several minutes, needs Chrome)
 *
 * WHY THIS EXISTS SEPARATELY FROM setup.mjs
 *
 * `setup.mjs` is the full production chain and assumes the real material: it
 * calls the Windows SAPI voice synthesiser, and it fails at stage 2 if there
 * is no source footage. Neither assumption holds on a public clone, where
 * there is no footage and no text-to-speech account, so the first thing a
 * newcomer would see is an error about a missing MP4 they have no way to get.
 *
 * This takes the same stages and makes every one of them work with what a
 * clone actually has. It is deliberately ordered so that nothing can fail for
 * a reason the person reading the output cannot act on.
 *
 * WHAT IT WILL AND WILL NOT PRODUCE
 *
 * It produces the whole experience: the orbital descent, the street-level
 * handover, the overlays, the captions, the original score, and - with
 * --video - both film cuts, validated.
 *
 * It does not produce narration, because speech synthesis is the one part of
 * this project that is neither original nor openly licensed. The film gets
 * music and captions and no narrator. Add your own voice with
 * `pnpm pipeline:voice` (Google Cloud, your account) or
 * `pnpm pipeline:voice:local` (Windows SAPI), then re-run `pnpm pipeline:mix`.
 */
import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const withVideo = process.argv.includes('--video');

const sh = (cmd, args) =>
  new Promise((resolve, reject) => {
    const p = spawn(cmd, args, {
      cwd: ROOT,
      stdio: 'inherit',
      // pnpm and npx resolve through .cmd shims on Windows, which spawn will
      // not find without a shell.
      shell: process.platform === 'win32',
    });
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} -> exit ${c}`))));
  });

const has = async (rel) => {
  try {
    await access(path.join(ROOT, rel));
    return true;
  } catch {
    return false;
  }
};

const stage = (n, title) =>
  console.log(`\n${'='.repeat(64)}\n  ${n}. ${title}\n${'='.repeat(64)}`);

try {
  /* 1. Footage. Must come before verify-assets, which counts a missing clip as
   * a failure and exits non-zero - correct for CI on the real repository, and
   * unhelpful as the first thing a newcomer sees. */
  stage(1, 'Footage');
  if (await has('assets/source/rocco-original.mp4')) {
    console.log('Source footage present - leaving it alone.');
  } else {
    console.log('No source footage; drawing a stand-in.\n');
    await sh('node', ['pipelines/placeholder/make-placeholder.mjs']);
  }

  /* Imagery lives once, in assets/imagery, and is copied into the web app's
   * public directory where the bundler can serve it. Must run before
   * verify-assets, which checks the destination. */
  await sh('node', ['scripts/sync-assets.mjs']);

  stage(2, 'Verify assets and tools');
  await sh('node', ['scripts/verify-assets.mjs']);

  /* 3. Frames, manifest and contact sheet, read out of whatever clip stage 1
   * left in place. The vision package's evidence frames come from here, and
   * its unit tests assert every one of them exists on disk. */
  stage(3, 'Inspect the footage');
  await sh('node', ['pipelines/inspect/inspect.mjs']);

  stage(4, 'Captions from the shared timeline');
  await sh('node', ['pipelines/narration/subtitles.mjs']);

  /* 5. Score, then mix. The mix stage needs to know whether a voice exists:
   * with stems it ducks the music under the narration, without them it masters
   * the score alone. Detected rather than configured, so adding a voice later
   * needs no flag change here. */
  stage(5, 'Score and mix');
  const voiceStems = ['universe', 'badalona', 'neighbourhood', 'rocco', 'roccovision', 'reveal'];
  const haveVoice = (
    await Promise.all(voiceStems.map((id) => has(`assets/audio/vo-${id}.wav`)))
  ).every(Boolean);
  if (haveVoice) {
    console.log('Voice stems found - mixing with narration.\n');
    await sh('node', ['pipelines/narration/mix.mjs']);
  } else {
    console.log(
      'No voice stems - mixing the score alone.\n' +
        'To add a narrator: pnpm pipeline:voice (Google Cloud) or\n' +
        '                   pnpm pipeline:voice:local (Windows SAPI),\n' +
        'then re-run pnpm pipeline:mix.\n',
    );
    await sh('node', ['pipelines/narration/mix.mjs', '--no-voice']);
  }

  stage(6, 'Build the static site');
  await sh('pnpm', ['--filter', '@roccovision/web', 'build']);

  if (!withVideo) {
    console.log(
      '\nDone.\n\n' +
        '  Site      apps/web/out  (pnpm dev to run it)\n' +
        '  Audio     assets/audio/mix.wav\n\n' +
        'To render the film as well: pnpm demo --video\n',
    );
  } else {
    /* 7. The film is a recording of the site, so it needs the export served
     * over HTTP - a file:// URL breaks the module graph and the fetches. */
    stage(7, 'Render the film');
    console.log('Serving apps/web/out on :4321 for capture...');
    const server = spawn('npx', ['serve', 'apps/web/out', '-l', '4321', '--no-clipboard'], {
      cwd: ROOT,
      stdio: 'ignore',
      shell: process.platform === 'win32',
    });
    try {
      await waitForServer('http://localhost:4321', 60_000);
      await sh('node', ['pipelines/render/capture.mjs', '--url=http://localhost:4321/render']);
      await sh('node', ['pipelines/render/encode.mjs']);
      stage(8, 'Validate the film');
      await sh('node', ['pipelines/validate/validate.mjs', 'output/video/roccovision-vertical.mp4']);
    } finally {
      server.kill();
    }
    console.log('\nDone.\n\n  Site  apps/web/out\n  Film  output/video/\n');
  }
} catch (e) {
  console.error(`\nFailed: ${e.message}\n`);
  process.exitCode = 1;
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not start at ${url}`);
}
