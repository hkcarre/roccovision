import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { totalDurationMs, NARRATION_TIMING } from '../../packages/timeline/index';
import { CREDITS } from '../../packages/credits/index';

const ROOT = path.resolve(__dirname, '../..');

/**
 * Audio was the part of this project that was twice declared finished while
 * being, in practice, inaudible: once because the website had no audio element
 * at all, and once because the only way to unmute was a button that read as a
 * status label. Both times every upstream stage was healthy.
 *
 * These assertions check the artefacts on disk rather than the pipeline's
 * opinion of itself. They are deliberately cheap - reading WAV headers, not
 * decoding audio - so they can run on every commit.
 */

/**
 * Parse a RIFF/WAVE header by walking its chunks.
 *
 * The obvious shortcut - read `fmt ` at offset 12 and `data` at 36 - works for
 * the minimal header score.mjs writes and is wrong for anything FFmpeg
 * produces, because FFmpeg inserts a `LIST`/INFO chunk in between. Reading a
 * fixed offset there yields a nonsense duration from whatever bytes happen to
 * sit at 40. Chunk order is not guaranteed by the format, so walk it.
 */
function wavHeader(file: string) {
  const b = readFileSync(file);
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  expect(b.toString('ascii', 8, 12)).toBe('WAVE');

  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataBytes = 0;

  let off = 12;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    const body = off + 8;

    if (id === 'fmt ') {
      channels = b.readUInt16LE(body + 2);
      sampleRate = b.readUInt32LE(body + 4);
      bitsPerSample = b.readUInt16LE(body + 14);
    } else if (id === 'data') {
      // A streamed WAV can carry a placeholder size; fall back to what is
      // actually on disk rather than reporting a duration of zero.
      dataBytes = size === 0 || size === 0xffffffff ? b.length - body : size;
      break;
    }

    // Chunks are word-aligned: an odd size is followed by a pad byte.
    off = body + size + (size % 2);
  }

  expect(bitsPerSample, `no fmt chunk in ${path.basename(file)}`).toBeGreaterThan(0);
  expect(dataBytes, `no data chunk in ${path.basename(file)}`).toBeGreaterThan(0);

  const bytesPerFrame = (bitsPerSample / 8) * channels;
  return {
    channels,
    sampleRate,
    bitsPerSample,
    durationSec: dataBytes / bytesPerFrame / sampleRate,
  };
}

const scoreFile = path.join(ROOT, 'assets/audio/score.wav');
const mixFile = path.join(ROOT, 'assets/audio/mix.wav');
const webFile = path.join(ROOT, 'apps/web/public/media/roccovision-mix.m4a');

/*
 * The WAVs are ~20 MB of reproducible output, so .gitignore keeps them out of
 * the repository. A fresh clone therefore has no score.wav and no mix.wav
 * until someone runs the pipeline, and asserting their existence
 * unconditionally would fail CI on every checkout - a red build that says
 * nothing about the code.
 *
 * The distinction worth preserving: an artefact that is ABSENT means the
 * pipeline has not been run, which is not a defect. An artefact that is
 * PRESENT but malformed is a real defect and must fail. So the shape checks
 * skip when there is nothing to check, and the checks below them - against
 * files that ARE committed - always run.
 */
const haveWavs = existsSync(scoreFile) && existsSync(mixFile);

/*
 * Whether a VOICE was rendered at all, which is a separate question from
 * whether the mix exists.
 *
 * `mix.mjs --no-voice` produces a legitimate music-only mix: the public
 * mirror of this repository ships no TTS output, so a clone builds a film
 * with a score and captions and nobody speaking. That mix is correct, and
 * asserting a narrator onto it would fail a build that has done nothing
 * wrong.
 *
 * The gate is the voice STEMS, deliberately - not a flag, not an env var, and
 * not anything the mix stage controls. If the stems are on disk then a voice
 * was rendered, and the mix is then REQUIRED to contain it. That keeps the
 * regression test honest: the only way to make it skip is to not have a voice
 * at all, which is a state you cannot reach by accident while shipping one.
 */
const voiceStems = NARRATION_TIMING.map((n) =>
  path.join(ROOT, `assets/audio/vo-${n.id}.wav`),
);
const haveVoice = voiceStems.length > 0 && voiceStems.every((f) => existsSync(f));
const noVoiceNote = haveVoice
  ? ''
  : ' [skipped: music-only build - no voice stems, so there is no narrator to find]';
const needsPipeline = haveWavs
  ? ''
  : ' [skipped: no rendered audio - run `pnpm pipeline:voice:local && pnpm pipeline:mix`]';

describe("Rocco's Theme", () => {
  it(`has been rendered${needsPipeline}`, () => {
    // Deliberately not an assertion on existence: see the note above. This
    // records in the test output which mode the suite ran in, so a green run
    // on a clone is not mistaken for a green run on a full build.
    expect(typeof haveWavs).toBe('boolean');
  });

  it.skipIf(!haveWavs)('is 48 kHz 16-bit stereo', () => {
    const h = wavHeader(scoreFile);
    expect(h.sampleRate).toBe(48_000);
    expect(h.bitsPerSample).toBe(16);
    expect(h.channels).toBe(2);
  });

  it.skipIf(!haveWavs)('is exactly as long as the timeline', () => {
    // The composition is written against a fixed bar count, so a scene-length
    // change in packages/timeline would leave music hanging over the end or
    // stopping short. mix.mjs enforces this too; this catches it earlier.
    const h = wavHeader(scoreFile);
    expect(h.durationSec).toBeCloseTo(totalDurationMs() / 1000, 2);
  });
});

/**
 * Read a WAV's PCM and report RMS in the 1-4 kHz speech-intelligibility band.
 *
 * An RBJ bandpass biquad, two octaves wide at 2 kHz, applied by hand so this
 * needs no FFmpeg and no dependency. Cross-checked against
 * `bandpass=f=2000:width_type=o:w=2` + `volumedetect` on the same file and the
 * same windows: agreement within 0.2 dB.
 */
function speechBandRms(file: string, startSec: number, endSec: number): number {
  const b = readFileSync(file);
  let off = 12;
  let rate = 0;
  let channels = 0;
  let bits = 0;
  let dataOff = 0;
  let dataLen = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      channels = b.readUInt16LE(body + 2);
      rate = b.readUInt32LE(body + 4);
      bits = b.readUInt16LE(body + 14);
    } else if (id === 'data') {
      dataOff = body;
      dataLen = size === 0 || size === 0xffffffff ? b.length - body : size;
      break;
    }
    off = body + size + (size % 2);
  }

  const octaves = 2;
  const f0 = 2000;
  const q = 1 / (2 * Math.sinh((Math.LN2 / 2) * octaves));
  const omega = (2 * Math.PI * f0) / rate;
  const alpha = Math.sin(omega) / (2 * q);
  const cosw = Math.cos(omega);
  const a0 = 1 + alpha;
  const B0 = alpha / a0;
  const B2 = -alpha / a0;
  const A1 = (-2 * cosw) / a0;
  const A2 = (1 - alpha) / a0;

  const frame = (bits / 8) * channels;
  // Settle the filter for 50 ms before the window so its state is not part of
  // the measurement.
  const from = dataOff + Math.floor(Math.max(0, startSec - 0.05) * rate) * frame;
  const measureFrom = dataOff + Math.floor(startSec * rate) * frame;
  const to = Math.min(dataOff + Math.floor(endSec * rate) * frame, dataOff + dataLen);

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let sum = 0;
  let n = 0;
  for (let p = from; p + frame <= to; p += frame) {
    let x = 0;
    for (let c = 0; c < channels; c++) x += b.readInt16LE(p + c * 2) / 32768;
    x /= channels;
    const y = B0 * x + B2 * x2 - A1 * y1 - A2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    if (p >= measureFrom) {
      sum += y * y;
      n++;
    }
  }
  return 20 * Math.log10(Math.sqrt(sum / n) || 1e-9);
}

/** Each spoken window, and a music-only stretch to compare it against. */
const SPEECH_WINDOWS = NARRATION_TIMING.map((span, i) => {
  const next = NARRATION_TIMING[i + 1];
  const gapStart = span.endMs + 150;
  const gapEnd = Math.min(next ? next.startMs - 150 : totalDurationMs() - 100, gapStart + 6000);
  return { id: span.id, startSec: span.startMs / 1000, endSec: span.endMs / 1000,
           gapStartSec: gapStart / 1000, gapEndSec: gapEnd / 1000 };
});

describe('the final mix', () => {
  it.skipIf(!haveWavs)('matches the timeline length', () => {
    expect(wavHeader(mixFile).durationSec).toBeCloseTo(totalDurationMs() / 1000, 2);
  });

  /**
   * THE test this project needed and did not have.
   *
   * The narration was reported inaudible four times. Every check in this file
   * passed throughout: the mix existed, was 48 kHz 16-bit stereo, was exactly
   * as long as the timeline, peaked under the ceiling, hit its loudness
   * target, was encoded to both codecs, was served, and was byte-identical in
   * production. All of that was true of a file with NO VOICE ON IT.
   *
   * The cause was a reused filtergraph label. `[vo]` fed the ducker's
   * sidechain and was then referenced a second time for the output mix; FFmpeg
   * does not error on that - at `-v verbose` it says "Binding input with label
   * 'vo' to input stream 0:0" and quietly substitutes score.wav. The mix was
   * therefore ducked score plus raw score, mastered to -16 LUFS: a valid,
   * clean, entirely instrumental track.
   *
   * No structural check can catch that, because nothing about the file is
   * structurally wrong. Only the content is. So this measures the content: in
   * the 1-4 kHz speech band, every spoken window must stand clearly above the
   * music-only stretch beside it.
   *
   * Measured margins - fixed: +10.2 to +26.0 dB. Broken: -11.2 to +4.4 dB.
   * The 6 dB bar sits in the gap between them with room on both sides.
   */
  it.skipIf(!haveWavs || !haveVoice)(`actually has the narrator on it${noVoiceNote}`, () => {
    const margins = SPEECH_WINDOWS.map((w) => {
      const spoken = speechBandRms(mixFile, w.startSec, w.endSec);
      const music = speechBandRms(mixFile, w.gapStartSec, w.gapEndSec);
      return { id: w.id, spoken, music, margin: spoken - music };
    });

    const detail = margins
      .map((m) => `${m.id}: ${m.margin.toFixed(1)} dB (voice ${m.spoken.toFixed(1)}, bed ${m.music.toFixed(1)})`)
      .join('\n  ');

    for (const m of margins) {
      expect(
        m.margin,
        `No narration detected over the bed.\n  ${detail}`,
      ).toBeGreaterThan(6);
    }
  });

  it('ships a web-ready copy for the website', () => {
    // The first build generated audio for the film only, so the exported MP4
    // had sound and the site was silent. This asserts the website's copy is
    // actually produced.
    expect(existsSync(webFile)).toBe(true);
    expect(statSync(webFile).size).toBeGreaterThan(200_000);
  });

  it('is served from every path the player requests', () => {
    // NarrationTrack.tsx hardcodes these URLs; a rename in the pipeline that
    // missed the component would be silent in every automated check except a
    // real browser load.
    const component = readFileSync(
      path.join(ROOT, 'apps/web/components/audio/NarrationTrack.tsx'),
      'utf8',
    );
    const srcs = [...component.matchAll(/<source\s+src="([^"]+)"/g)].map((m) => m[1]);

    // Two codecs on purpose: AAC is missing from open-source Chromium builds,
    // where a lone .m4a produced MEDIA_ERR_SRC_NOT_SUPPORTED and silence.
    // Opus is the royalty-free fallback. Losing either one re-breaks a real
    // set of browsers, so both are asserted.
    expect(srcs).toContain('/media/roccovision-mix.m4a');
    expect(srcs).toContain('/media/roccovision-mix.webm');

    for (const src of srcs) {
      const served = path.join(ROOT, 'apps/web/public', src.replace(/^\//, ''));
      expect(existsSync(served), `${src} is referenced but not served`).toBe(true);
    }
  });
});

describe('music licensing', () => {
  it('credits the score as an original work', () => {
    const score = CREDITS.entries.find((e) => e.id === 'score');
    expect(score).toBeDefined();
    expect(score!.license).toMatch(/original/i);
  });

  it('points at a score file that exists', () => {
    const score = CREDITS.entries.find((e) => e.id === 'score')!;
    expect(existsSync(path.join(ROOT, score.url))).toBe(true);
  });

  it('declares no third-party music anywhere', () => {
    // The project's cheapest guarantee: if nothing is sampled, there is no
    // music licence to clear. This asserts the claim stays true as the
    // registry grows.
    const musical = CREDITS.entries.filter(
      (e) => e.category === 'audio' && !/original/i.test(e.license),
    );
    for (const e of musical) {
      // Voice synthesis is allowed in this category; sampled or licensed
      // music is not.
      expect(e.usage.toLowerCase()).toMatch(/voice|narration|speech|text-to-speech/);
    }
  });
});
