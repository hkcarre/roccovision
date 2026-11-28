#!/usr/bin/env node
/**
 * Generate SRT and WebVTT subtitles from the shared timeline.
 *
 * The site and the film both read their captions from here, so caption timing
 * can never disagree between the two.
 *
 *   node pipelines/narration/subtitles.mjs
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTimeline } from '../lib/load-timeline.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const { buildSubtitleCues, toSRT, toVTT, SCENES } = await loadTimeline();

const cues = buildSubtitleCues(SCENES);
const srt = toSRT(cues);
const vtt = toVTT(cues);

const targets = [
  [path.join(ROOT, 'output/video/roccovision.srt'), srt],
  [path.join(ROOT, 'output/video/roccovision.vtt'), vtt],
  [path.join(ROOT, 'apps/web/public/media/roccovision.vtt'), vtt],
];

for (const [file, content] of targets) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, 'utf8');
  console.log('wrote', path.relative(ROOT, file));
}

console.log(`${cues.length} cues, last ends at ${(cues.at(-1).endMs / 1000).toFixed(2)}s`);
