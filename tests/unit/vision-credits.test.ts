import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  ROCCO_OBSERVATIONS,
  validateObservationSet,
  observationsAt,
  comedyAt,
} from '../../packages/vision/index';
import { CREDITS, requiredAttributions, githubEntries } from '../../packages/credits/index';

const ROOT = path.resolve(__dirname, '../..');

describe('observation schema', () => {
  it('accepts the shipped observation set', () => {
    expect(validateObservationSet(ROCCO_OBSERVATIONS)).toEqual([]);
  });

  it('rejects a non-object', () => {
    expect(validateObservationSet(null).length).toBeGreaterThan(0);
    expect(validateObservationSet('nope').length).toBeGreaterThan(0);
  });

  it('rejects an observation with no evidence frame', () => {
    const bad = {
      ...ROCCO_OBSERVATIONS,
      observations: [{ ...ROCCO_OBSERVATIONS.observations[0], evidenceFrame: '' }],
    };
    expect(validateObservationSet(bad).join(' ')).toMatch(/evidenceFrame/);
  });

  it('rejects a timestamp beyond the source duration', () => {
    const bad = {
      ...ROCCO_OBSERVATIONS,
      observations: [{ ...ROCCO_OBSERVATIONS.observations[0], timestamp: 999 }],
    };
    expect(validateObservationSet(bad).join(' ')).toMatch(/beyond the source duration/);
  });

  it('rejects duplicate observation ids', () => {
    const o = ROCCO_OBSERVATIONS.observations[0];
    const bad = { ...ROCCO_OBSERVATIONS, observations: [o, { ...o }] };
    expect(validateObservationSet(bad).join(' ')).toMatch(/duplicate id/);
  });

  it('rejects a confidence outside 0..1', () => {
    const bad = {
      ...ROCCO_OBSERVATIONS,
      observations: [{ ...ROCCO_OBSERVATIONS.observations[0], confidence: 1.4 }],
    };
    expect(validateObservationSet(bad).join(' ')).toMatch(/confidence/);
  });

  it('rejects a joke that is not grounded in a real observation', () => {
    const bad = {
      ...ROCCO_OBSERVATIONS,
      comedy: [{ id: 'j', timestamp: 1, line: 'x', groundedIn: 'obs-nope' }],
    };
    expect(validateObservationSet(bad).join(' ')).toMatch(/not a known observation/);
  });
});

describe('honesty contract', () => {
  it('states that confidence is not a calibrated probability', () => {
    expect(ROCCO_OBSERVATIONS.analysis.disclaimer).toMatch(/not calibrated probabilities/i);
  });

  it('names what produced the analysis', () => {
    expect(ROCCO_OBSERVATIONS.analysis.producedBy).toBeTruthy();
    expect(ROCCO_OBSERVATIONS.analysis.method).toMatch(/ffmpeg/i);
  });

  it('records at least one uncertainty, so the layer can say "I do not know"', () => {
    expect(ROCCO_OBSERVATIONS.uncertainties.length).toBeGreaterThan(0);
  });

  it('refuses to infer emotional state', () => {
    const emotion = ROCCO_OBSERVATIONS.uncertainties.find((u) => u.id === 'unc-emotion');
    expect(emotion).toBeDefined();
    expect(emotion!.reason).toMatch(/cannot be read reliably/i);
  });

  it('refuses to claim the filming location', () => {
    const loc = ROCCO_OBSERVATIONS.uncertainties.find((u) => u.id === 'unc-location');
    expect(loc!.reason).toMatch(/not a derived filming location/i);
  });

  it('grounds every observation in a frame that actually exists on disk', () => {
    for (const o of ROCCO_OBSERVATIONS.observations) {
      expect(existsSync(path.join(ROOT, o.evidenceFrame))).toBe(true);
    }
  });

  it('grounds every joke in a real observation', () => {
    const ids = new Set(ROCCO_OBSERVATIONS.observations.map((o) => o.id));
    for (const beat of ROCCO_OBSERVATIONS.comedy) {
      expect(ids.has(beat.groundedIn)).toBe(true);
    }
  });
});

describe('observation lookup', () => {
  it('finds observations near a timestamp, nearest first', () => {
    const near = observationsAt(2, 2.5);
    expect(near.length).toBeGreaterThan(0);
    expect(near[0].timestamp).toBe(2);
  });

  it('returns nothing far outside the clip', () => {
    expect(observationsAt(500, 1)).toEqual([]);
  });

  it('finds a comedy beat near a timestamp', () => {
    expect(comedyAt(2, 2.5)).toBeDefined();
    expect(comedyAt(500, 1)).toBeUndefined();
  });
});

describe('credits registry', () => {
  it('has entries with the required fields', () => {
    expect(CREDITS.entries.length).toBeGreaterThan(5);
    for (const e of CREDITS.entries) {
      expect(e.id).toBeTruthy();
      expect(e.name).toBeTruthy();
      expect(e.license).toBeTruthy();
      expect(e.usage).toBeTruthy();
      expect(e.version).toBeTruthy();
    }
  });

  it('uses unique ids', () => {
    const ids = CREDITS.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('records a verification date', () => {
    expect(CREDITS.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('gives attribution text wherever attribution is required', () => {
    for (const e of CREDITS.entries) {
      if (e.attributionRequired) expect(e.attributionText).toBeTruthy();
    }
    expect(requiredAttributions().length).toBeGreaterThan(0);
  });

  it('credits OpenStreetMap, which the map data requires', () => {
    const osm = CREDITS.entries.find((e) => e.id === 'openstreetmap');
    expect(osm).toBeDefined();
    expect(osm!.license).toMatch(/ODbL/);
    expect(osm!.attributionRequired).toBe(true);
  });

  it('links real repositories for the open-source credits', () => {
    const gh = githubEntries();
    expect(gh.length).toBeGreaterThan(5);
    for (const e of gh) expect(e.url).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+/);
  });

  it('declares the footage as owner-held rather than openly licensed', () => {
    const footage = CREDITS.entries.find((e) => e.id === 'rocco-footage');
    expect(footage!.license).toMatch(/owner/i);
  });

  it('uses no third-party music, so there is no music licence to clear', () => {
    const music = CREDITS.entries.filter(
      (e) => e.category === 'audio' && /music|track|song/i.test(e.name),
    );
    expect(music).toEqual([]);
    const score = CREDITS.entries.find((e) => e.id === 'score');
    expect(score!.license).toMatch(/Original work/i);
  });
});
