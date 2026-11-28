#!/usr/bin/env node
/**
 * "Rocco's Theme" — an original score, synthesised sample by sample.
 *
 *   node pipelines/narration/score.mjs                      # gothic: the shipped score
 *   node pipelines/narration/score.mjs --style=flamenco      # the earlier nylon-guitar cue
 *   node pipelines/narration/score.mjs --out=candidate.wav   # render somewhere else
 *
 * WHY NOT FFMPEG OSCILLATORS
 *
 * The first score was three detuned sine drones plus brown noise, shaped by
 * volume envelopes. That is ambient texture, not music: no notes, no rhythm,
 * nothing anyone could hum. FFmpeg's filter graph is the wrong instrument for
 * writing a tune — every note means another input and another expression, and
 * you cannot express a plucked string in it at all.
 *
 * Generating the samples directly is less code, not more, and gives real
 * envelopes, real voicings and physical-modelling synthesis.
 *
 * WHY IT STILL CARRIES NO LICENCE RISK
 *
 * Nothing here is sampled or recorded. Every sound is computed from noise and
 * arithmetic: Karplus-Strong for the plucked strings, filtered sawtooths for
 * the bass, shaped noise for percussion. The composition is written out below
 * as note data. There is no third-party music anywhere in this project.
 *
 * THE MUSIC
 *
 * E Phrygian, the flamenco mode — the flattened second (F natural over E) is
 * what makes a progression sound Spanish in one chord. The harmony is the
 * Andalusian cadence, Am–G–F–E, which is the Mediterranean in four chords and
 * has been in Catalan and Andalusian folk music for centuries.
 *
 * Rocco's motif is deliberately small and a bit cheeky: four notes, repeated,
 * slightly too pleased with itself. A big heroic theme would be funnier for
 * five seconds and tiring for fifty. The joke is that the music takes a very
 * small dog extremely seriously.
 *
 * 120 BPM, so a bar is exactly 2 seconds and the 54-second timeline is 27 bars
 * on the nose. Section boundaries are placed against the scene cuts.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const SR = 48_000;
const BPM = 120;
const SPB = 60 / BPM; // 0.5 s per beat
const TOTAL_S = 54;
const N = Math.round(TOTAL_S * SR);

const L = new Float32Array(N);
const R = new Float32Array(N);

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** MIDI note number to frequency. 69 = A4 = 440 Hz. */
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Beats to samples. */
const beat = (b) => Math.round(b * SPB * SR);

/**
 * Add a mono voice into the stereo bus at a pan position.
 * pan: -1 hard left, 0 centre, +1 hard right. Equal-power, so moving a voice
 * across the image does not change how loud it sounds.
 */
function place(buf, startSample, gain, pan) {
  const theta = ((pan + 1) / 2) * (Math.PI / 2);
  const gl = Math.cos(theta) * gain;
  const gr = Math.sin(theta) * gain;
  for (let i = 0; i < buf.length; i++) {
    const j = startSample + i;
    if (j < 0 || j >= N) continue;
    L[j] += buf[i] * gl;
    R[j] += buf[i] * gr;
  }
}

/** Deterministic noise, so the score renders identically every time. */
let seed = 0x9e3779b9;
function rnd() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) / 0xffffffff) * 2 - 1;
}

/* ------------------------------------------------------------------ *
 * Instruments
 * ------------------------------------------------------------------ */

/**
 * Plucked nylon string, Karplus-Strong.
 *
 * Fill a delay line one wavelength long with noise, then repeatedly average
 * adjacent samples. The averaging is a lowpass, so high partials die first and
 * the tone settles onto the fundamental — which is what a real string does.
 * Thirty lines of arithmetic and it sounds like a guitar.
 */
function pluck(freq, durS, { damping = 0.9965, tone = 0.5, drive = 0 } = {}) {
  const len = Math.max(2, Math.round(SR / freq));
  const ring = new Float32Array(len);

  // A lowpassed burst gives a rounded nylon attack; raw white noise sounds
  // like a harpsichord.
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = last * (1 - tone) + rnd() * tone;
    ring[i] = last;
  }

  const out = new Float32Array(Math.round(durS * SR));
  let idx = 0;
  for (let i = 0; i < out.length; i++) {
    const cur = ring[idx];
    const nxt = ring[(idx + 1) % len];
    const avg = (cur + nxt) * 0.5 * damping;
    ring[idx] = avg;
    let v = cur;
    if (drive > 0) v = Math.tanh(v * (1 + drive * 4)) / (1 + drive);
    out[i] = v;
    idx = (idx + 1) % len;
  }

  // Fade the tail so a stopped note does not click.
  const fade = Math.min(out.length, Math.round(0.02 * SR));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

/**
 * Bass: a sawtooth through a resonant-ish lowpass with its own envelope.
 * The filter opens on the attack and closes as the note decays, which is what
 * gives a plucked bass its "thump" rather than a flat buzz.
 */
function bass(freq, durS, gainShape = 1) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  let phase = 0;
  const inc = freq / SR;
  let lp1 = 0;
  let lp2 = 0;

  for (let i = 0; i < len; i++) {
    const t = i / len;
    phase = (phase + inc) % 1;
    const saw = phase * 2 - 1;
    // Square an octave down, mixed under, for weight.
    const sub = Math.sin(2 * Math.PI * (phase * 0.5)) * 0.5;
    const raw = saw * 0.7 + sub;

    // Cutoff sweeps down across the note.
    const cut = 0.10 + 0.30 * Math.exp(-5 * t);
    lp1 += cut * (raw - lp1);
    lp2 += cut * (lp1 - lp2);

    const env = Math.min(1, i / (0.004 * SR)) * Math.exp(-3.2 * t);
    out[i] = lp2 * env * gainShape;
  }
  return out;
}

/**
 * Lead: a soft pulse wave with vibrato. Narrower pulse than a square, which
 * reads as reedy rather than chiptune.
 */
function lead(freq, durS) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  let phase = 0;
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const t = i / len;
    const secs = i / SR;
    // Vibrato arrives late, the way a player leans on a held note.
    const vib = 1 + Math.sin(2 * Math.PI * 5.2 * secs) * 0.004 * Math.min(1, secs / 0.25);
    phase = (phase + (freq * vib) / SR) % 1;
    const pulse = phase < 0.32 ? 1 : -1;
    lp += 0.14 * (pulse - lp);

    const attack = Math.min(1, i / (0.012 * SR));
    const release = Math.min(1, (len - i) / (0.05 * SR));
    const env = attack * release * (0.72 + 0.28 * Math.exp(-1.6 * t));
    out[i] = lp * env;
  }
  return out;
}

/** Warm pad for the long chords under the orbital scenes. */
function pad(freq, durS) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  // Three slightly detuned saws - the classic way to get width from nothing.
  const det = [0.996, 1.0, 1.005];
  const ph = [0.1, 0.4, 0.75];
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    let v = 0;
    for (let d = 0; d < 3; d++) {
      ph[d] = (ph[d] + (freq * det[d]) / SR) % 1;
      v += ph[d] * 2 - 1;
    }
    v /= 3;
    lp += 0.055 * (v - lp);
    // Long swell in, long fall out.
    const env = Math.sin(Math.PI * Math.min(1, t)) ** 1.3;
    out[i] = lp * env;
  }
  return out;
}

/** Kick: a pitch-dropping sine. */
function kick() {
  const len = Math.round(0.26 * SR);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const f = 118 * Math.exp(-15 * t) + 44;
    phase += f / SR;
    const env = Math.exp(-7.5 * t);
    out[i] = Math.sin(2 * Math.PI * phase) * env;
  }
  return out;
}

/** Shaker: bandpassed noise, very short. Keeps the pulse without a drum kit. */
function shaker(durS = 0.055, bright = 1) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const n = rnd();
    hp = 0.92 * (hp + n - prev);
    prev = n;
    out[i] = hp * Math.exp(-14 * t) * bright;
  }
  return out;
}

/**
 * Palmas — the handclap that drives flamenco. Three noise bursts a few
 * milliseconds apart read as a clap; one burst reads as a click.
 */
function clap() {
  const len = Math.round(0.2 * SR);
  const out = new Float32Array(len);
  const offs = [0, 0.011, 0.021].map((s) => Math.round(s * SR));
  let bp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    let amp = 0;
    for (const o of offs) if (i >= o) amp += Math.exp(-((i - o) / SR) * 48);
    const n = rnd();
    bp = 0.86 * (bp + n - prev);
    prev = n;
    out[i] = bp * Math.min(amp, 1.6) * 0.55;
  }
  return out;
}

/** A low swell for the descent — rises, then lands. */
function riser(durS) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  let phase = 0;
  let prev = 0;
  let bp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const f = 60 + 420 * t * t;
    phase += f / SR;
    const n = rnd();
    bp = 0.8 * (bp + n - prev);
    prev = n;
    const tone = Math.sin(2 * Math.PI * phase) * 0.5 + bp * 0.5;
    out[i] = tone * (t ** 2.2) * 0.9;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * The arrangement
 * ------------------------------------------------------------------ */

// Andalusian cadence. One chord per bar, cycling.
const Am = [45, 52, 57, 60, 64];
const G = [43, 50, 55, 59, 62];
const F = [41, 48, 53, 57, 60];
const E = [40, 47, 52, 56, 59]; // G#3 - the raised third that makes it land
const PROG = [Am, G, F, E];
const ROOTS = [45, 43, 41, 40];

const BARS = 27;

/**
 * Per-bar intensity, shaped against the six scenes rather than a generic
 * build. The dip at bar 24 is the match cut - the music gets out of the way
 * of the final line, then resolves.
 */
function density(bar) {
  if (bar < 4) return 0.25; // universe: sparse, mysterious
  if (bar < 8) return 0.5; // badalona: bass arrives
  if (bar < 11) return 0.72; // neighbourhood: groove settles
  if (bar < 17) return 1.0; // rocco: the theme, full
  if (bar < 24) return 0.92; // roccovision: driving, slightly tighter
  return 0.45; // reveal: clears for the punchline
}

/**
 * Harpsichord. Karplus-Strong again, but with the opposite settings to the
 * nylon pluck above: a raw white-noise burst instead of a lowpassed one, and
 * much heavier damping. That is the whole difference between a guitar and a
 * harpsichord - the attack keeps its high partials, then the string dies fast.
 *
 * Two strings per note, detuned a few cents, because a real harpsichord
 * plucks a course of two and the beating between them is the jangle.
 */
function harpsichord(freq, durS, { gain = 1 } = {}) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  for (const det of [0.9985, 1.0015]) {
    const l = Math.max(2, Math.round(SR / (freq * det)));
    const ring = new Float32Array(l);
    for (let i = 0; i < l; i++) ring[i] = rnd();
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      ring[idx] = (cur + ring[(idx + 1) % l]) * 0.5 * 0.9955;
      out[i] += Math.tanh(cur * 1.4) * 0.5 * gain;
      idx = (idx + 1) % l;
    }
  }
  // Harpsichord has no sustain pedal: the damper lands when the key releases.
  const fade = Math.min(len, Math.round(0.03 * SR));
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  return out;
}

/**
 * Timpani: a pitched sine with a noise transient and a long decay. The pitch
 * drops a little as it rings, which is what makes a drum read as skin rather
 * than as a sine tone.
 */
function timpani(freq, { durS = 1.8 } = {}) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  let phase = 0;
  let phase2 = 0;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const f = freq * (1 + 0.06 * Math.exp(-28 * t));
    phase += f / SR;
    phase2 += (f * 1.504) / SR; // an inharmonic partial: the membrane mode
    const n = rnd();
    hp = 0.9 * (hp + n - prev);
    prev = n;
    const body = Math.sin(2 * Math.PI * phase) + Math.sin(2 * Math.PI * phase2) * 0.18;
    out[i] = (body * Math.exp(-2.6 * t) + hp * Math.exp(-70 * t) * 0.5) * 0.8;
  }
  return out;
}

/**
 * Brass section. Stacked saws, a slow-ish attack and a lowpass that opens as
 * the note arrives - the horn equivalent of the bass filter above. Three
 * detuned voices read as a section rather than one player.
 */
function brass(freq, durS) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  const det = [0.994, 1.0, 1.007];
  const ph = [0.0, 0.33, 0.66];
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const secs = i / SR;
    const vib = 1 + Math.sin(2 * Math.PI * 4.4 * secs) * 0.003 * Math.min(1, secs / 0.3);
    let v = 0;
    for (let d = 0; d < 3; d++) {
      ph[d] = (ph[d] + (freq * det[d] * vib) / SR) % 1;
      v += ph[d] * 2 - 1;
    }
    v /= 3;
    // Cutoff opens on the attack: that sweep is the "blat" of a brass entry.
    const cut = 0.07 + 0.26 * Math.min(1, secs / 0.07);
    lp1 += cut * (v - lp1);
    lp2 += cut * (lp1 - lp2);
    const attack = Math.min(1, secs / 0.035);
    const release = Math.min(1, (len - i) / (0.09 * SR));
    out[i] = Math.tanh(lp2 * 1.6) * attack * release * (0.75 + 0.25 * Math.exp(-1.2 * t));
  }
  return out;
}

/**
 * Choir "aah". Saw stack through two fixed resonances near the first two
 * formants of an open vowel, which is enough for the ear to hear voices
 * rather than strings. Slow random drift per voice so it never sounds like
 * one person multiplied.
 */
function choir(freq, durS) {
  const len = Math.round(durS * SR);
  const out = new Float32Array(len);
  const det = [0.9955, 1.0, 1.0045, 1.009];
  const ph = [0.2, 0.55, 0.8, 0.05];
  const drift = det.map(() => rnd() * 0.0012);
  let b1 = 0;
  let b1p = 0;
  let b2 = 0;
  let b2p = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const secs = i / SR;
    let v = 0;
    for (let d = 0; d < 4; d++) {
      const wob = 1 + drift[d] * Math.sin(2 * Math.PI * (0.7 + d * 0.21) * secs);
      ph[d] = (ph[d] + (freq * det[d] * wob) / SR) % 1;
      v += ph[d] * 2 - 1;
    }
    v /= 4;
    lp += 0.09 * (v - lp);
    // Two resonant bandpasses ~700 Hz and ~1150 Hz: the vowel.
    const k1 = 700 / SR;
    const k2 = 1150 / SR;
    b1 += k1 * (lp - b1 - b1p * 0.35);
    b1p += k1 * b1;
    b2 += k2 * (lp - b2 - b2p * 0.5);
    b2p += k2 * b2;
    const env = Math.sin(Math.PI * Math.min(1, t)) ** 1.1;
    out[i] = (lp * 0.5 + b1 * 1.6 + b2 * 0.9) * env * 0.6;
  }
  return out;
}

/**
 * Finger snap. Shorter and drier than the palmas clap: one burst, a sharp
 * bandpass around 2.5 kHz, gone in 60 ms. This is the sound that does the
 * most work in the whole arrangement - it is what makes a minor-key cue read
 * as playful rather than threatening.
 */
function snap() {
  const len = Math.round(0.09 * SR);
  const out = new Float32Array(len);
  let bp = 0;
  let bpp = 0;
  const k = 2500 / SR;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const n = rnd() * Math.exp(-((i / SR) * 320));
    bp += k * (n - bp - bpp * 0.22);
    bpp += k * bp;
    out[i] = (bp * 2.4 + n * 0.5) * Math.exp(-26 * t);
  }
  return out;
}

/** Cymbal swell into a crash - the thing that makes a build feel like a build. */
function swell(durS, { crash = true } = {}) {
  const len = Math.round(durS * SR);
  const tail = crash ? Math.round(1.1 * SR) : 0;
  const out = new Float32Array(len + tail);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len + tail; i++) {
    const n = rnd();
    hp = 0.96 * (hp + n - prev);
    prev = n;
    if (i < len) {
      const t = i / len;
      out[i] = hp * (t ** 3) * 0.5;
    } else {
      const t = (i - len) / tail;
      out[i] = hp * Math.exp(-3.4 * t) * 0.55;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * The arrangements
 *
 * Two of them, sharing one harmony, one tempo and one set of scene
 * boundaries. Either renders a drop-in score.wav, so changing the music
 * never costs a frame re-capture - only a remix and a re-encode.
 * ------------------------------------------------------------------ */

/**
 * Style 1: "Rocco's Theme (Flamenco)" - nylon guitar, palmas, shaker.
 */
function arrangeFlamenco() {
  /* ---- pad: the harmonic bed, present throughout ---- */
  for (let b = 0; b < BARS; b++) {
    const chord = PROG[b % 4];
    const d = density(b);
    const at = beat(b * 4);
    // Root and fifth only early on; the full voicing once the theme arrives.
    const voices = b < 8 ? chord.slice(0, 2) : chord.slice(0, 4);
    voices.forEach((note, i) => {
      const buf = pad(hz(note - 12), SPB * 4.3);
      place(buf, at, 0.085 * (0.55 + d * 0.45), (i - 1.2) * 0.22);
    });
  }

  /* ---- plucked arpeggios: the Spanish guitar ---- */
  for (let b = 2; b < BARS; b++) {
    const chord = PROG[b % 4];
    const d = density(b);
    if (d < 0.3) continue;

    // Eighth-note arpeggio, up and back - a simple rasgueado-ish figure.
    const pattern = d > 0.8 ? [0, 2, 3, 4, 3, 2, 1, 2] : [0, 2, 3, 2, 1, 2, 3, 2];
    for (let s = 0; s < 8; s++) {
      // Thin the pattern out in the quieter sections.
      if (d < 0.6 && s % 2 === 1) continue;
      if (d < 0.78 && s === 5) continue;

      const note = chord[pattern[s] % chord.length];
      const at = beat(b * 4 + s * 0.5);
      // Swing: nudge the offbeats late. Straight eighths sound mechanical.
      const swing = s % 2 === 1 ? Math.round(0.028 * SR) : 0;
      const buf = pluck(hz(note), 1.1, { damping: 0.9968, tone: 0.55 });
      const accent = s === 0 ? 1.25 : s === 4 ? 1.1 : 0.85;
      place(buf, at + swing, 0.17 * accent * (0.5 + d * 0.5), -0.3 + (s % 4) * 0.13);
    }
  }

  /* ---- bass ---- */
  for (let b = 4; b < BARS; b++) {
    const d = density(b);
    const root = ROOTS[b % 4] - 12;
    // Root on 1, fifth on 3, with a walking eighth into the next bar.
    const figure =
      d > 0.85
        ? [[0, root, 0.9], [1.5, root + 7, 0.45], [2, root, 0.9], [3, root + 7, 0.45], [3.5, root + 10, 0.4]]
        : [[0, root, 1.4], [2, root + 7, 1.2]];

    for (const [bt, note, dur] of figure) {
      const buf = bass(hz(note), dur * SPB);
      place(buf, beat(b * 4 + bt), 0.42 * (0.6 + d * 0.4), 0);
    }
  }

  /* ---- percussion ---- */
  for (let b = 3; b < BARS; b++) {
    const d = density(b);

    // Shaker on eighths, dropping out where the music thins.
    for (let s = 0; s < 8; s++) {
      if (d < 0.5 && s % 4 !== 0) continue;
      if (d < 0.75 && s % 2 === 1) continue;
      const swing = s % 2 === 1 ? Math.round(0.028 * SR) : 0;
      const accent = s % 2 === 0 ? 1 : 0.55;
      place(shaker(0.05, accent), beat(b * 4 + s * 0.5) + swing, 0.2 * d, 0.42);
    }

    if (d < 0.45) continue;

    place(kick(), beat(b * 4), 0.55 * d, 0);
    if (d > 0.7) place(kick(), beat(b * 4 + 2.5), 0.4 * d, 0);

    // Palmas on 2 and 4.
    if (d > 0.65) {
      place(clap(), beat(b * 4 + 1), 0.3 * d, -0.35);
      place(clap(), beat(b * 4 + 3), 0.3 * d, 0.35);
    }
  }

  /* ---- Rocco's motif ----
   *
   * Four notes: E F E C. The F natural against an E root is the Phrygian
   * second, which is the whole Spanish flavour in a single interval. It enters
   * when Rocco does and gets steadily more self-important.
   */
  const MOTIF = [
    [0, 64, 0.5],
    [0.5, 65, 0.5],
    [1, 64, 0.75],
    [2, 60, 1.0],
  ];

  const ANSWER = [
    [0, 62, 0.5],
    [0.5, 60, 0.5],
    [1, 59, 0.75],
    [2, 57, 1.25],
  ];

  // Bars 11-16 are the Rocco scene; 17-23 the RoccoVision scene, an octave of
  // the same idea so the two read as one character.
  const MOTIF_BARS = [
    [11, MOTIF, 0],
    [12, ANSWER, 0],
    [13, MOTIF, 0],
    [14, ANSWER, -12],
    [15, MOTIF, 0],
    [16, ANSWER, 0],
    [18, MOTIF, 12],
    [19, ANSWER, 12],
    [21, MOTIF, 12],
    [22, ANSWER, 0],
    [24, MOTIF, 0],
  ];

  for (const [b, phrase, shift] of MOTIF_BARS) {
    for (const [bt, note, dur] of phrase) {
      const buf = lead(hz(note + shift), dur * SPB * 0.95);
      place(buf, beat(b * 4 + bt), 0.155, -0.12);
      // A quiet plucked double an octave up - adds sparkle without a second
      // melody fighting the first.
      if (shift >= 0) {
        const sparkle = pluck(hz(note + shift + 12), 0.5, { damping: 0.993, tone: 0.7 });
        place(sparkle, beat(b * 4 + bt), 0.045, 0.45);
      }
    }
  }

  /* ---- transitions ---- */

  // A riser into Rocco's entrance (bar 11 = 22 s) and into RoccoVision
  // (bar 17 = 34 s), landing on the downbeat.
  for (const b of [11, 17]) {
    const dur = 1.6;
    place(riser(dur), beat(b * 4) - Math.round(dur * SR), 0.22, 0);
  }

  // Low impacts on the scene cuts, for weight under the picture.
  for (const b of [4, 8, 11, 17, 24]) {
    const len = Math.round(1.2 * SR);
    const buf = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      phase += (72 * Math.exp(-4 * t) + 36) / SR;
      buf[i] = Math.sin(2 * Math.PI * phase) * Math.exp(-3.4 * t);
    }
    place(buf, beat(b * 4), 0.3, 0);
  }

  /* ---- the final chord ---- */
  {
    // Resolve to E major - picardy third against the minor mode, so the ending
    // reads as pleased with itself rather than sad. Rocco won.
    const at = beat(25 * 4);
    [40, 47, 52, 56, 59, 64].forEach((note, i) => {
      place(pluck(hz(note), 4.0, { damping: 0.9985, tone: 0.5 }), at + i * Math.round(0.035 * SR), 0.2, (i - 2.5) * 0.14);
    });
    place(bass(hz(28), 3.2), at, 0.42, 0);
    place(kick(), at, 0.6, 0);
  }
}

/**
 * Style 2: "Rocco's Theme (Gothic)".
 *
 * Same key, same harmony, same 27 bars, same scene boundaries - a different
 * orchestra and a different attitude. Where the flamenco arrangement is warm
 * and nylon-stringed, this one is harpsichord, timpani, brass and choir: the
 * kooky-gothic idiom, which is minor mode plus staccato plus snaps.
 *
 * On the obvious reference: the Addams Family theme is a 1964 composition and
 * is still in copyright, so none of it is here. What IS here is the idiom -
 * a harpsichord playing a tumbling minor figure while snapped fingers answer
 * the phrase. Instrumentation and mode are style, not authorship; the tune
 * below is written from scratch and resolves differently.
 *
 * It takes the small dog even more seriously than the first version did,
 * which is the joke.
 */
function arrangeGothic() {
  /* ---- choir and low strings: the cathedral bed ---- */
  for (let b = 0; b < BARS; b++) {
    const chord = PROG[b % 4];
    const d = density(b);
    const at = beat(b * 4);

    // Low octaves for weight, present from the first bar.
    place(pad(hz(chord[0] - 24), SPB * 4.3), at, 0.1 * (0.6 + d * 0.4), 0);
    place(pad(hz(chord[0] - 12), SPB * 4.3), at, 0.06 * (0.6 + d * 0.4), -0.15);

    // The choir arrives with Badalona and sings the upper voicing.
    if (b >= 4) {
      const voices = d > 0.8 ? chord.slice(1, 5) : chord.slice(1, 3);
      voices.forEach((note, i) => {
        place(choir(hz(note), SPB * 4.2), at, 0.055 * (0.5 + d * 0.5), (i - 1.5) * 0.3);
      });
    }
  }

  /* ---- harpsichord ostinato: the engine of the whole cue ----
   *
   * Sixteenths, tumbling down the chord and back up, staccato. The pattern is
   * asymmetric on purpose - a figure that resolves neatly every four notes
   * becomes wallpaper in about eight bars.
   */
  const OSTINATO = [0, 2, 4, 3, 2, 1, 2, 3, 4, 3, 2, 0, 1, 2, 1, 0];
  for (let b = 1; b < BARS; b++) {
    const chord = PROG[b % 4];
    const d = density(b);
    if (d < 0.3) continue;

    for (let s = 0; s < 16; s++) {
      // Thin to eighths, then quarters, as the music drops back.
      if (d < 0.8 && s % 2 === 1) continue;
      if (d < 0.5 && s % 4 !== 0) continue;

      const note = chord[OSTINATO[s] % chord.length];
      const accent = s === 0 ? 1.3 : s === 8 ? 1.12 : s % 4 === 0 ? 1.0 : 0.72;
      // Staccato: each note is shorter than the gap to the next one.
      place(
        harpsichord(hz(note), 0.2 + (s % 4 === 0 ? 0.1 : 0)),
        beat(b * 4 + s * 0.25),
        0.115 * accent * (0.45 + d * 0.55),
        // Alternating hands, panned apart.
        s % 2 === 0 ? -0.28 : 0.3,
      );
    }
  }

  /* ---- timpani ---- */
  for (let b = 2; b < BARS; b++) {
    const d = density(b);
    const root = ROOTS[b % 4] - 24;
    if (d < 0.3) continue;

    place(timpani(hz(root)), beat(b * 4), 0.46 * (0.6 + d * 0.4), -0.1);
    if (d > 0.6) place(timpani(hz(root + 7), { durS: 1.1 }), beat(b * 4 + 2.5), 0.3 * d, 0.12);

    // A roll in the bar before each entrance: thirty-second notes, crescendo.
    if (b === 10 || b === 16 || b === 24) {
      for (let s = 0; s < 16; s++) {
        const t = s / 16;
        place(
          timpani(hz(root), { durS: 0.3 }),
          beat(b * 4 + 2 + s * 0.125),
          0.1 + 0.3 * t * t,
          s % 2 === 0 ? -0.2 : 0.2,
        );
      }
    }
  }

  /* ---- brass ---- */
  for (let b = 6; b < BARS; b++) {
    const chord = PROG[b % 4];
    const d = density(b);
    if (d < 0.6) continue;

    // Chord stab on the downbeat.
    [chord[0], chord[2], chord[3]].forEach((note, i) => {
      place(brass(hz(note - 12), SPB * 1.4), beat(b * 4), 0.075 * d, (i - 1) * 0.26);
    });

    // An answering stab off the third beat once the cue is driving.
    if (d > 0.85) {
      [chord[1], chord[3]].forEach((note, i) => {
        place(brass(hz(note - 12), SPB * 0.7), beat(b * 4 + 2.5), 0.05 * d, i ? 0.3 : -0.3);
      });
    }
  }

  /* ---- bass ---- */
  for (let b = 3; b < BARS; b++) {
    const d = density(b);
    const root = ROOTS[b % 4] - 12;
    const figure =
      d > 0.85
        ? [[0, root, 0.7], [1, root, 0.4], [2, root + 7, 0.7], [3, root + 3, 0.4], [3.5, root + 5, 0.4]]
        : [[0, root, 1.6], [2, root + 7, 1.2]];
    for (const [bt, note, dur] of figure) {
      place(bass(hz(note), dur * SPB), beat(b * 4 + bt), 0.4 * (0.6 + d * 0.4), 0);
    }
  }

  /* ---- snaps ----
   *
   * On 2 and 4, and doubled into a snap-snap answer at the end of the motif
   * bars. Dry, close, slightly left and right of centre so they feel like two
   * hands rather than one sample.
   */
  for (let b = 2; b < BARS; b++) {
    const d = density(b);
    if (d < 0.35) continue;
    place(snap(), beat(b * 4 + 1), 0.4 * d, -0.42);
    place(snap(), beat(b * 4 + 3), 0.4 * d, 0.44);
    if (d > 0.85) {
      place(snap(), beat(b * 4 + 3.5), 0.26 * d, 0.2);
      place(snap(), beat(b * 4 + 3.75), 0.3 * d, -0.2);
    }
  }

  /* ---- the motif ----
   *
   * Rises E-G-B, leans on C (the flattened sixth, which is the gothic
   * colour), then falls back. The answer inverts it and lands on the fifth,
   * so the phrase asks a question and the next bar answers it.
   */
  const RISE = [
    [0, 64, 0.22],
    [0.5, 67, 0.22],
    [1, 71, 0.22],
    [1.5, 72, 0.5],
    [2.5, 71, 0.9],
  ];
  const FALL = [
    [0, 71, 0.22],
    [0.5, 72, 0.22],
    [1, 71, 0.22],
    [1.5, 67, 0.5],
    [2.5, 64, 1.1],
  ];

  const PHRASES = [
    [11, RISE, 0],
    [12, FALL, 0],
    [13, RISE, 0],
    [14, FALL, -12],
    [15, RISE, 0],
    [16, FALL, 0],
    [18, RISE, 12],
    [19, FALL, 12],
    [21, RISE, 12],
    [22, FALL, 0],
    [24, RISE, 0],
  ];

  for (const [b, phrase, shift] of PHRASES) {
    for (const [bt, note, dur] of phrase) {
      const at = beat(b * 4 + bt);
      // Harpsichord states the tune; brass doubles it an octave down for size.
      place(harpsichord(hz(note + shift), dur * SPB * 1.1, { gain: 1.15 }), at, 0.17, -0.1);
      place(brass(hz(note + shift - 12), dur * SPB), at, 0.055, 0.12);
      if (shift >= 0) {
        place(pluck(hz(note + shift + 12), 0.4, { damping: 0.991, tone: 0.9 }), at, 0.035, 0.45);
      }
    }
  }

  /* ---- transitions ---- */
  for (const b of [11, 17]) {
    const dur = 1.9;
    place(swell(dur), beat(b * 4) - Math.round(dur * SR), 0.14, 0);
    place(riser(dur * 0.85), beat(b * 4) - Math.round(dur * 0.85 * SR), 0.2, 0);
  }

  for (const b of [4, 8, 11, 17, 24]) {
    place(timpani(hz(ROOTS[b % 4] - 24), { durS: 2.4 }), beat(b * 4), 0.5, 0);
  }

  /* ---- the final chord ---- */
  {
    const at = beat(25 * 4);
    // E major, picardy third again: G#4 = 68. Rocco still won.
    const voicing = [40, 47, 52, 56, 59, 64, 68];
    voicing.forEach((note, i) => {
      place(harpsichord(hz(note), 3.4), at + i * Math.round(0.022 * SR), 0.14, (i - 3) * 0.12);
      if (i > 1) place(choir(hz(note), 3.6), at, 0.05, (i - 3) * 0.14);
    });
    [40, 56, 59].forEach((note, i) => {
      place(brass(hz(note), 2.6), at, 0.08, (i - 1) * 0.22);
    });
    place(bass(hz(28), 3.2), at, 0.42, 0);
    place(timpani(hz(28), { durS: 3.2 }), at, 0.55, 0);
    place(swell(0.5), at - Math.round(0.5 * SR), 0.16, 0);
    // One last snap, alone, after everything else has decayed.
    place(snap(), at + beat(5), 0.38, 0);
  }
}

/* ------------------------------------------------------------------ *
 * Which arrangement to render
 * ------------------------------------------------------------------ */

const STYLES = { flamenco: arrangeFlamenco, gothic: arrangeGothic };
const DESCRIPTIONS = {
  flamenco: 'E Phrygian, Andalusian cadence (Am-G-F-E) - nylon guitar and palmas',
  gothic: 'E Phrygian, Andalusian cadence (Am-G-F-E) - harpsichord, timpani, snaps',
};

const styleArg = (process.argv.find((a) => a.startsWith('--style=')) ?? '').split('=')[1] || 'gothic';
if (!STYLES[styleArg]) {
  console.error(`Unknown --style=${styleArg}. Choose one of: ${Object.keys(STYLES).join(', ')}.`);
  process.exit(1);
}
const outArg = (process.argv.find((a) => a.startsWith('--out=')) ?? '').split('=')[1] || 'score.wav';

STYLES[styleArg]();

/* ------------------------------------------------------------------ *
 * Master
 * ------------------------------------------------------------------ */

/**
 * Soft-knee limiting via tanh, then normalise to a conservative peak.
 *
 * The score is the bed, not the point - `mix.mjs` ducks it another 7:1 under
 * the narration. Leaving headroom here means that ducking has something to
 * work with instead of squashing an already-flat signal.
 */
let peak = 0;
for (let i = 0; i < N; i++) {
  L[i] = Math.tanh(L[i] * 1.15) * 0.87;
  R[i] = Math.tanh(R[i] * 1.15) * 0.87;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}

const target = 0.72;
const norm = peak > 0 ? target / peak : 1;

// 10 ms fades at both ends so the file never starts or stops on a click.
const fade = Math.round(0.01 * SR);

const bytes = Buffer.alloc(44 + N * 4);
bytes.write('RIFF', 0);
bytes.writeUInt32LE(36 + N * 4, 4);
bytes.write('WAVE', 8);
bytes.write('fmt ', 12);
bytes.writeUInt32LE(16, 16);
bytes.writeUInt16LE(1, 20); // PCM
bytes.writeUInt16LE(2, 22); // stereo
bytes.writeUInt32LE(SR, 24);
bytes.writeUInt32LE(SR * 4, 28); // byte rate
bytes.writeUInt16LE(4, 32); // block align
bytes.writeUInt16LE(16, 34); // bits
bytes.write('data', 36);
bytes.writeUInt32LE(N * 4, 40);

for (let i = 0; i < N; i++) {
  let g = norm;
  if (i < fade) g *= i / fade;
  if (i > N - fade) g *= (N - i) / fade;
  const l = Math.max(-1, Math.min(1, L[i] * g));
  const r = Math.max(-1, Math.min(1, R[i] * g));
  bytes.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  bytes.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}

const OUT = path.join(ROOT, 'assets/audio');
await mkdir(OUT, { recursive: true });
const file = path.join(OUT, outArg);
await writeFile(file, bytes);

console.log(`  ${outArg.padEnd(14)} ${TOTAL_S.toFixed(2)}s  ${BARS} bars @ ${BPM} BPM, style "${styleArg}"`);
console.log(`                 ${DESCRIPTIONS[styleArg]}`);
console.log(`                 peak before normalise ${peak.toFixed(3)} -> ${target}`);
