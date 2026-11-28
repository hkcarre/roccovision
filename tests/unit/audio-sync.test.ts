import { describe, it, expect } from 'vitest';
import { decideSeek, isSpeaking, SYNC, type SyncInput } from '../../apps/web/lib/audioSync';
import { NARRATION_TIMING } from '../../packages/timeline/index';

/**
 * Regression tests for the bug that made the website silent.
 *
 * Measured in Chrome against the real static export, with software rendering
 * standing in for a slow GPU: the audio playhead sat at 0.000 s for 24 straight
 * seconds while `NarrationTrack` issued 301 seeks and `seeking` stayed true.
 * Swallowing the repeat seeks in the same build let the playhead reach 30.09 s.
 *
 * The mechanism is a livelock. The drift effect ran on every animation frame.
 * While the element was mid-seek it reported `currentTime === 0`, so the drift
 * against a timeline already seconds in looked enormous, so it seeked again -
 * and setting `currentTime` on a seeking element ABORTS the seek in flight.
 * A new seek every 16 ms meant no seek ever completed, `currentTime` never
 * left zero, and the condition that triggered the seek stayed true forever.
 * Nothing played: not the narration, not the score.
 *
 * The guard that matters is the first one. The rest keep a slow clock from
 * chopping words.
 */

const base: SyncInput = {
  ms: 12000,
  prevMs: 11983,
  audioS: 12.0,
  seeking: false,
  readyState: 4,
  playing: true,
  lastCorrectionAt: null,
  now: 100000,
};

describe('decideSeek - the livelock guard', () => {
  it('never seeks while a seek is already in flight', () => {
    // The exact shape of the failure: huge apparent drift because a mid-seek
    // element reports 0, which is precisely when seeking again is fatal.
    expect(decideSeek({ ...base, seeking: true, audioS: 0 })).toBeNull();
  });

  it('never seeks before the element knows its own duration', () => {
    expect(decideSeek({ ...base, readyState: 0, audioS: 0 })).toBeNull();
  });

  it('cannot issue a second correction within the cooldown', () => {
    const input = { ...base, audioS: 9.0, now: 100000, lastCorrectionAt: 99800 };
    expect(decideSeek(input)).toBeNull();
    expect(decideSeek({ ...input, now: 100000 + SYNC.cooldownMs + 1 })).toBeCloseTo(12.0, 3);
  });

  it('rate-limits hard enough that a 60 fps clock cannot storm the element', () => {
    // 54 s of film at one correction per cooldown is the worst case.
    const worstCase = Math.ceil(54000 / SYNC.cooldownMs);
    expect(worstCase).toBeLessThan(120);
  });
});

describe('decideSeek - leaving speech alone', () => {
  it('does not correct mid-word for ordinary drift', () => {
    // 22.42 s - 29.15 s is the "His name is Rocco..." line.
    expect(decideSeek({ ...base, ms: 25000, prevMs: 24983, audioS: 25.4 })).toBeNull();
  });

  it('does correct the same drift between lines', () => {
    expect(decideSeek({ ...base, ms: 32000, prevMs: 31983, audioS: 32.4 })).toBeCloseTo(32.0, 3);
  });

  it('corrects mid-word anyway once the audio is more than a second out', () => {
    // Returning from a backgrounded tab: a second adrift is worse than a clip.
    const out = decideSeek({ ...base, ms: 25000, prevMs: 24983, audioS: 27.5 });
    expect(out).toBeCloseTo(25.0, 3);
  });

  it('ignores drift smaller than the dead zone', () => {
    expect(decideSeek({ ...base, ms: 32000, prevMs: 31983, audioS: 32.1 })).toBeNull();
  });

  it('does not touch the element when the film is paused', () => {
    expect(decideSeek({ ...base, ms: 32000, prevMs: 31983, audioS: 33.0, playing: false })).toBeNull();
  });
});

describe('decideSeek - scrubs', () => {
  it('follows a scrub immediately, even into the middle of a line', () => {
    // The user dragged the scrubber: the picture moved, so the audio must too.
    const out = decideSeek({ ...base, ms: 25000, prevMs: 4000, audioS: 4.0 });
    expect(out).toBeCloseTo(25.0, 3);
  });

  it('follows a scrub even inside the cooldown', () => {
    const out = decideSeek({
      ...base, ms: 25000, prevMs: 4000, audioS: 4.0,
      now: 100000, lastCorrectionAt: 99900,
    });
    expect(out).toBeCloseTo(25.0, 3);
  });

  it('does not mistake one slow frame for a scrub', () => {
    // A 300 ms frame is a stall, not a seek request.
    expect(decideSeek({ ...base, ms: 12300, prevMs: 12000, audioS: 12.31 })).toBeNull();
  });
});

describe('isSpeaking', () => {
  it('agrees with the measured narration spans', () => {
    for (const span of NARRATION_TIMING) {
      expect(isSpeaking(span.startMs + 50), span.id).toBe(true);
      expect(isSpeaking(span.endMs - 50), span.id).toBe(true);
    }
  });

  it('treats the gaps between lines as safe to correct in', () => {
    expect(isSpeaking(6000)).toBe(false);
    expect(isSpeaking(32000)).toBe(false);
    expect(isSpeaking(45000)).toBe(false);
  });

  it('pads the edges so a correction cannot clip the first or last syllable', () => {
    const first = NARRATION_TIMING[0];
    expect(isSpeaking(first.startMs - 60)).toBe(true);
    expect(isSpeaking(first.endMs + 60)).toBe(true);
  });
});
