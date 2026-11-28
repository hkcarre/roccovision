import { describe, it, expect } from 'vitest';
import {
  SCENES,
  TIMELINE,
  sceneAt,
  sceneStartMs,
  totalDurationMs,
  buildSubtitleCues,
  splitForCaptions,
  srtTime,
  toSRT,
  toVTT,
  NARRATION_TIMING,
} from '../../packages/timeline/index';

describe('timeline structure', () => {
  it('runs between 45 and 60 seconds, as the social brief requires', () => {
    const seconds = totalDurationMs() / 1000;
    expect(seconds).toBeGreaterThanOrEqual(45);
    expect(seconds).toBeLessThanOrEqual(60);
  });

  it('has unique, contiguously indexed scenes', () => {
    const ids = SCENES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    SCENES.forEach((s, i) => expect(s.index).toBe(i));
  });

  it('gives every scene a positive duration', () => {
    for (const s of SCENES) expect(s.durationMs).toBeGreaterThan(0);
  });

  it('keeps every source video range inside the 19.5s original footage', () => {
    for (const s of SCENES) {
      if (!s.sourceVideoRange) continue;
      expect(s.sourceVideoRange.start).toBeGreaterThanOrEqual(0);
      expect(s.sourceVideoRange.end).toBeLessThanOrEqual(19.5);
      // end === start is legal and meaningful: it holds a single frame, which
      // is what the match cut into the reveal does.
      expect(s.sourceVideoRange.end).toBeGreaterThanOrEqual(s.sourceVideoRange.start);
    }
  });

  it('holds a single frame for the match cut into the reveal', () => {
    const reveal = SCENES.find((s) => s.id === 'reveal');
    expect(reveal?.transition).toBe('match-cut');
    expect(reveal?.sourceVideoRange?.start).toBe(reveal?.sourceVideoRange?.end);
  });

  it('uses the original footage for the reveal, not a substitute', () => {
    const rocco = SCENES.find((s) => s.id === 'rocco');
    expect(rocco?.renderer).toBe('video');
    expect(rocco?.sourceVideoRange).toBeDefined();
  });
});

describe('sceneStartMs', () => {
  it('returns 0 for the first scene', () => {
    expect(sceneStartMs(SCENES[0].id)).toBe(0);
  });

  it('accumulates durations in order', () => {
    expect(sceneStartMs('badalona')).toBe(SCENES[0].durationMs);
    expect(sceneStartMs('neighbourhood')).toBe(SCENES[0].durationMs + SCENES[1].durationMs);
  });

  it('throws on an unknown scene rather than returning a silent zero', () => {
    expect(() => sceneStartMs('does-not-exist')).toThrow(/Unknown scene/);
  });
});

describe('sceneAt', () => {
  it('resolves the first scene at t=0', () => {
    expect(sceneAt(0).scene.id).toBe('universe');
    expect(sceneAt(0).progress).toBe(0);
  });

  it('resolves each scene at its own midpoint', () => {
    for (const s of SCENES) {
      const mid = sceneStartMs(s.id) + s.durationMs / 2;
      const r = sceneAt(mid);
      expect(r.scene.id).toBe(s.id);
      expect(r.progress).toBeCloseTo(0.5, 5);
    }
  });

  it('lands on the boundary scene, not the one before it', () => {
    const boundary = SCENES[0].durationMs;
    expect(sceneAt(boundary).scene.id).toBe('badalona');
    expect(sceneAt(boundary - 1).scene.id).toBe('universe');
  });

  it('clamps out-of-range input instead of throwing', () => {
    expect(sceneAt(-5000).scene.id).toBe('universe');
    expect(sceneAt(totalDurationMs() + 10_000).scene.id).toBe(SCENES.at(-1)!.id);
  });
});

describe('captions', () => {
  it('splits long narration into readable chunks', () => {
    const chunks = splitForCaptions(
      'His name is Rocco. His responsibilities are extensive. His salary is paid entirely in treats.',
    );
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(46);
  });

  it('leaves a short line untouched', () => {
    expect(splitForCaptions('One small dog.')).toEqual(['One small dog.']);
  });

  it('produces cues that never overlap and stay in order', () => {
    const cues = buildSubtitleCues();
    expect(cues.length).toBeGreaterThan(0);
    for (let i = 1; i < cues.length; i++) {
      expect(cues[i].startMs).toBeGreaterThanOrEqual(cues[i - 1].endMs);
    }
  });

  it('keeps every cue inside the film', () => {
    const total = totalDurationMs();
    for (const c of buildSubtitleCues()) {
      expect(c.startMs).toBeGreaterThanOrEqual(0);
      expect(c.endMs).toBeLessThanOrEqual(total);
      expect(c.endMs).toBeGreaterThan(c.startMs);
    }
  });

  it('keeps each cue on screen long enough to read', () => {
    for (const c of buildSubtitleCues()) {
      expect(c.endMs - c.startMs).toBeGreaterThanOrEqual(500);
    }
  });

  /**
   * The captions used to be spread across the whole SCENE rather than across
   * the spoken line. Because every scene is much longer than its narration -
   * `rocco` is 13 s of picture carrying 6.7 s of speech - the closing caption
   * of each line arrived up to 3.1 s after those words had been said, and sat
   * there up to 6 s after the line was over. For a viewer reading the caption
   * and listening for the words, the audio looked broken when it was fine.
   *
   * Captions are the fallback for muted viewing, so a mistimed caption is not
   * a cosmetic defect: it is the fallback lying.
   */
  it('cues the captions to the words, not to the shot', () => {
    const cues = buildSubtitleCues();
    for (const span of NARRATION_TIMING) {
      const scene = SCENES.find((s) => s.id === span.id)!;
      const text = splitForCaptions(scene.narration!);
      const mine = cues.filter((c) => text.includes(c.text));
      expect(mine.length, span.id).toBe(text.length);

      // The first caption lands on the first syllable.
      expect(mine[0].startMs, span.id).toBe(span.startMs);

      // Nothing appears after the voice has stopped, beyond the reading hold.
      const last = mine[mine.length - 1];
      expect(last.startMs, span.id).toBeLessThan(span.endMs);
      expect(last.endMs - span.endMs, span.id).toBeLessThanOrEqual(500);
    }
  });

  it('never shows a caption more than half a second out of step with the voice', () => {
    const cues = buildSubtitleCues();
    for (const span of NARRATION_TIMING) {
      const scene = SCENES.find((s) => s.id === span.id)!;
      for (const c of cues.filter((x) => splitForCaptions(scene.narration!).includes(x.text))) {
        expect(c.startMs, `${span.id}: "${c.text}"`).toBeGreaterThanOrEqual(span.startMs - 500);
        expect(c.startMs, `${span.id}: "${c.text}"`).toBeLessThanOrEqual(span.endMs);
      }
    }
  });

  it('formats SRT timestamps correctly', () => {
    expect(srtTime(0)).toBe('00:00:00,000');
    expect(srtTime(1234)).toBe('00:00:01,234');
    expect(srtTime(61_000)).toBe('00:01:01,000');
    expect(srtTime(3_661_500)).toBe('01:01:01,500');
  });

  it('emits well-formed SRT and VTT', () => {
    const srt = toSRT();
    // 420 ms is the lead-in the mix applies: the first caption appears with
    // the first syllable, not 70 ms ahead of it.
    expect(srt).toMatch(/^1\n00:00:00,420 --> /);
    expect(srt.trimEnd().split('\n\n').length).toBe(buildSubtitleCues().length);

    const vtt = toVTT();
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('.');
    expect(vtt).not.toMatch(/\d,\d{3} -->/);
  });
});

describe('timeline export', () => {
  it('declares 30 fps, matching the source footage', () => {
    expect(TIMELINE.fps).toBe(30);
  });
});
