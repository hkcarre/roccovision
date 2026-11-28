import { describe, it, expect } from 'vitest';
import {
  BADALONA_PUBLIC,
  haversineMetres,
  slerpLatLon,
  normaliseLon,
  isValidLatLon,
  latLonToVector3,
  bearingDegrees,
  altitudeToZoom,
  formatLatLon,
  deg2rad,
  rad2deg,
} from '../../packages/geospatial/coordinates';
import {
  DESCENT_KEYFRAMES,
  sampleDescent,
  validateKeyframes,
  shouldHandOverToMap,
  easeInOutCubic,
  easeOutQuint,
} from '../../packages/geospatial/camera-path';

describe('coordinates', () => {
  it('places Badalona on the Catalan coast', () => {
    // Sanity bounds for the Barcelona metropolitan area.
    expect(BADALONA_PUBLIC.lat).toBeGreaterThan(41.3);
    expect(BADALONA_PUBLIC.lat).toBeLessThan(41.6);
    expect(BADALONA_PUBLIC.lon).toBeGreaterThan(2.0);
    expect(BADALONA_PUBLIC.lon).toBeLessThan(2.4);
  });

  it('documents that the destination is not the filming location', () => {
    expect(BADALONA_PUBLIC.note).toMatch(/not the verified filming location/i);
  });

  it('converts degrees and radians round-trip', () => {
    expect(rad2deg(deg2rad(41.45))).toBeCloseTo(41.45, 10);
  });

  it('normalises longitude into [-180, 180)', () => {
    expect(normaliseLon(190)).toBeCloseTo(-170);
    expect(normaliseLon(-190)).toBeCloseTo(170);
    expect(normaliseLon(360)).toBeCloseTo(0);
    expect(normaliseLon(2.2474)).toBeCloseTo(2.2474);
  });

  it('validates coordinates', () => {
    expect(isValidLatLon({ lat: 41.45, lon: 2.2474 })).toBe(true);
    expect(isValidLatLon({ lat: 91, lon: 0 })).toBe(false);
    expect(isValidLatLon({ lat: 0, lon: 181 })).toBe(false);
    expect(isValidLatLon({ lat: NaN, lon: 0 })).toBe(false);
  });

  it('measures a known distance: Badalona to Barcelona city centre', () => {
    // Real-world separation is roughly 9-11 km.
    const d = haversineMetres(BADALONA_PUBLIC, { lat: 41.3874, lon: 2.1686 });
    expect(d).toBeGreaterThan(7_000);
    expect(d).toBeLessThan(13_000);
  });

  it('returns zero distance for identical points', () => {
    expect(haversineMetres(BADALONA_PUBLIC, BADALONA_PUBLIC)).toBeCloseTo(0, 6);
  });

  it('maps lat/lon onto the unit sphere', () => {
    const north = latLonToVector3(90, 0, 1);
    expect(north.y).toBeCloseTo(1, 6);
    const equator = latLonToVector3(0, 0, 1);
    expect(equator.y).toBeCloseTo(0, 6);
    const len = Math.hypot(equator.x, equator.y, equator.z);
    expect(len).toBeCloseTo(1, 6);
  });

  it('computes a northward bearing as roughly 0 degrees', () => {
    const b = bearingDegrees({ lat: 0, lon: 0 }, { lat: 10, lon: 0 });
    expect(b).toBeCloseTo(0, 3);
  });

  it('formats coordinates with hemispheres', () => {
    expect(formatLatLon({ lat: 41.45, lon: 2.2474 })).toContain('N');
    expect(formatLatLon({ lat: 41.45, lon: 2.2474 })).toContain('E');
    expect(formatLatLon({ lat: -33.9, lon: -58.4 })).toContain('S');
    expect(formatLatLon({ lat: -33.9, lon: -58.4 })).toContain('W');
  });

  it('derives a higher zoom for a lower altitude', () => {
    expect(altitudeToZoom(500)).toBeGreaterThan(altitudeToZoom(50_000));
  });
});

describe('slerpLatLon', () => {
  it('returns the endpoints exactly', () => {
    const a = { lat: 48.5, lon: 9 };
    const b = { lat: 41.45, lon: 2.2474 };
    expect(slerpLatLon(a, b, 0).lat).toBeCloseTo(a.lat, 6);
    expect(slerpLatLon(a, b, 1).lat).toBeCloseTo(b.lat, 6);
    expect(slerpLatLon(a, b, 1).lon).toBeCloseTo(b.lon, 6);
  });

  it('puts the midpoint on the great circle between the two points', () => {
    const a = { lat: 0, lon: 0 };
    const b = { lat: 0, lon: 90 };
    const mid = slerpLatLon(a, b, 0.5);
    expect(mid.lat).toBeCloseTo(0, 6);
    expect(mid.lon).toBeCloseTo(45, 6);
  });

  it('is stable when both points coincide', () => {
    const p = { lat: 41.45, lon: 2.2474 };
    const mid = slerpLatLon(p, p, 0.5);
    expect(mid.lat).toBeCloseTo(p.lat, 10);
  });
});

describe('descent path', () => {
  it('is a valid keyframe set', () => {
    expect(validateKeyframes()).toEqual([]);
  });

  it('starts in orbit and finishes over Badalona', () => {
    const start = sampleDescent(0);
    const end = sampleDescent(1);
    expect(start.altitude).toBeGreaterThan(10_000_000);
    expect(end.altitude).toBeLessThan(2_000);
    expect(end.lat).toBeCloseTo(BADALONA_PUBLIC.lat, 3);
    expect(end.lon).toBeCloseTo(BADALONA_PUBLIC.lon, 3);
  });

  it('descends monotonically', () => {
    let previous = Infinity;
    for (let t = 0; t <= 1; t += 0.01) {
      const { altitude } = sampleDescent(t);
      expect(altitude).toBeLessThanOrEqual(previous + 1e-6);
      previous = altitude;
    }
  });

  it('never leaves valid coordinate space', () => {
    for (let t = 0; t <= 1; t += 0.005) {
      const s = sampleDescent(t);
      expect(isValidLatLon(s)).toBe(true);
      expect(Number.isFinite(s.altitude)).toBe(true);
      expect(s.altitude).toBeGreaterThan(0);
    }
  });

  it('clamps input outside 0..1', () => {
    expect(sampleDescent(-1).altitude).toBe(sampleDescent(0).altitude);
    expect(sampleDescent(5).altitude).toBe(sampleDescent(1).altitude);
  });

  it('hands over to the street map only near the ground', () => {
    expect(shouldHandOverToMap(sampleDescent(0))).toBe(false);
    expect(shouldHandOverToMap(sampleDescent(1))).toBe(true);
  });

  it('passes close to each named waypoint at its own t', () => {
    for (const k of DESCENT_KEYFRAMES) {
      const s = sampleDescent(k.t);
      expect(haversineMetres(s, k)).toBeLessThan(5_000);
    }
  });

  it('rejects a malformed keyframe set', () => {
    const broken = [
      { ...DESCENT_KEYFRAMES[0] },
      { ...DESCENT_KEYFRAMES[1], t: 0, altitude: 99_000_000 },
    ];
    expect(validateKeyframes(broken as never).length).toBeGreaterThan(0);
  });
});

describe('easing', () => {
  it('pins the endpoints', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeOutQuint(0)).toBe(0);
    expect(easeOutQuint(1)).toBe(1);
  });

  it('is symmetric about the midpoint for ease-in-out', () => {
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10);
    expect(easeInOutCubic(0.25) + easeInOutCubic(0.75)).toBeCloseTo(1, 10);
  });

  it('decelerates for ease-out', () => {
    expect(easeOutQuint(0.5)).toBeGreaterThan(0.5);
  });
});
