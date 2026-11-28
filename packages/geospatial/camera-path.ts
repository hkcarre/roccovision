import type { CameraKeyframe } from '@roccovision/timeline';
import { BADALONA_PUBLIC, WAYPOINTS, slerpLatLon, normaliseLon, clampLat } from './coordinates';

/**
 * The Earth-to-Badalona descent, expressed as real geographic keyframes.
 *
 * Altitudes are camera height above the surface in metres. The sequence is
 * deliberately non-linear in altitude: slow and wide at the top, accelerating
 * through the mid-range, then easing out at street level, which is what makes
 * the descent read as cinematic rather than mechanical.
 */
export const DESCENT_KEYFRAMES: CameraKeyframe[] = [
  {
    id: 'orbit',
    label: 'LOW EARTH ORBIT',
    t: 0,
    lat: WAYPOINTS.orbit.lat,
    lon: WAYPOINTS.orbit.lon,
    altitude: 18_000_000,
    pitch: -90,
    bearing: 0,
  },
  {
    id: 'europe',
    label: 'EUROPE',
    t: 0.3,
    lat: WAYPOINTS.europe.lat,
    lon: WAYPOINTS.europe.lon,
    altitude: 5_200_000,
    pitch: -85,
    bearing: 8,
  },
  {
    id: 'iberia',
    label: 'IBERIAN PENINSULA',
    t: 0.52,
    lat: WAYPOINTS.iberia.lat,
    lon: WAYPOINTS.iberia.lon,
    altitude: 1_800_000,
    pitch: -78,
    bearing: 22,
  },
  {
    id: 'catalonia',
    label: 'CATALONIA',
    t: 0.72,
    lat: WAYPOINTS.catalonia.lat,
    lon: WAYPOINTS.catalonia.lon,
    altitude: 420_000,
    pitch: -70,
    bearing: 34,
  },
  {
    id: 'barcelona-metro',
    label: 'BARCELONA METROPOLITAN AREA',
    t: 0.88,
    lat: WAYPOINTS.barcelonaMetro.lat,
    lon: WAYPOINTS.barcelonaMetro.lon,
    altitude: 46_000,
    pitch: -62,
    bearing: 40,
  },
  {
    id: 'badalona',
    label: 'BADALONA',
    t: 1,
    lat: BADALONA_PUBLIC.lat,
    lon: BADALONA_PUBLIC.lon,
    altitude: 900,
    pitch: -55,
    bearing: 44,
  },
];

export type CameraState = {
  lat: number;
  lon: number;
  altitude: number;
  pitch: number;
  bearing: number;
  /** Label of the keyframe the camera is heading towards. */
  label: string;
};

/** Cubic ease-in-out. */
export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Quintic ease-out, used for the final approach so the camera settles gently. */
export const easeOutQuint = (t: number): number => 1 - Math.pow(1 - t, 5);

/** Smooth acceleration away from orbit. */
export const easeInQuad = (t: number): number => t * t;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Shortest-path angular interpolation in degrees. */
function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return a + diff * t;
}

/**
 * Sample the descent at normalised time `t` (0..1).
 *
 * Latitude/longitude follow great-circle interpolation; altitude is
 * interpolated logarithmically so each order of magnitude gets roughly equal
 * screen time, which is what makes an Earth-to-street descent feel continuous.
 */
export function sampleDescent(
  t: number,
  keyframes: CameraKeyframe[] = DESCENT_KEYFRAMES,
): CameraState {
  const clamped = Math.max(0, Math.min(1, t));

  if (clamped <= keyframes[0].t) {
    const k = keyframes[0];
    return { lat: k.lat, lon: k.lon, altitude: k.altitude, pitch: k.pitch ?? -90, bearing: k.bearing ?? 0, label: k.label };
  }

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (clamped > b.t) continue;

    const span = b.t - a.t;
    const localT = span <= 0 ? 1 : (clamped - a.t) / span;

    // Accelerate out of orbit, ease into the ground.
    const isFirst = i === 0;
    const isLast = i === keyframes.length - 2;
    const eased = isFirst ? easeInQuad(localT) : isLast ? easeOutQuint(localT) : easeInOutCubic(localT);

    const pos = slerpLatLon({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }, eased);

    // Logarithmic altitude keeps perceived descent speed constant.
    const altitude = Math.exp(lerp(Math.log(a.altitude), Math.log(b.altitude), eased));

    return {
      lat: clampLat(pos.lat),
      lon: normaliseLon(pos.lon),
      altitude,
      pitch: lerpAngle(a.pitch ?? -90, b.pitch ?? -90, eased),
      bearing: lerpAngle(a.bearing ?? 0, b.bearing ?? 0, eased),
      label: b.label,
    };
  }

  const k = keyframes[keyframes.length - 1];
  return { lat: k.lat, lon: k.lon, altitude: k.altitude, pitch: k.pitch ?? -90, bearing: k.bearing ?? 0, label: k.label };
}

/**
 * The portion of the descent handled by the 3D globe renderer.
 * Below this altitude the experience hands over to the vector-tile map.
 */
export const GLOBE_HANDOVER_ALTITUDE_M = 46_000;

/** True when the globe should yield the frame to the street-level map. */
export function shouldHandOverToMap(state: CameraState): boolean {
  return state.altitude <= GLOBE_HANDOVER_ALTITUDE_M;
}

/** Validate a keyframe list: monotonic t, descending altitude, legal coords. */
export function validateKeyframes(keyframes: CameraKeyframe[] = DESCENT_KEYFRAMES): string[] {
  const errors: string[] = [];
  if (keyframes.length < 2) errors.push('A descent needs at least two keyframes.');
  keyframes.forEach((k, i) => {
    if (k.lat < -90 || k.lat > 90) errors.push(`${k.id}: latitude out of range`);
    if (k.lon < -180 || k.lon > 180) errors.push(`${k.id}: longitude out of range`);
    if (k.altitude <= 0) errors.push(`${k.id}: altitude must be positive`);
    if (i > 0) {
      const prev = keyframes[i - 1];
      if (k.t <= prev.t) errors.push(`${k.id}: t must increase monotonically`);
      if (k.altitude >= prev.altitude) errors.push(`${k.id}: altitude must decrease`);
    }
  });
  if (keyframes[0]?.t !== 0) errors.push('First keyframe must be at t = 0.');
  if (keyframes[keyframes.length - 1]?.t !== 1) errors.push('Last keyframe must be at t = 1.');
  return errors;
}
