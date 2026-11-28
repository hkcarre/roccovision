/**
 * App-level geospatial helpers.
 *
 * The maths lives in `@roccovision/geospatial` so the video pipeline can use
 * it too. This module only holds presentation concerns that belong to the
 * website.
 */
export {
  BADALONA_PUBLIC,
  WAYPOINTS,
  DESCENT_KEYFRAMES,
  sampleDescent,
  shouldHandOverToMap,
  GLOBE_HANDOVER_ALTITUDE_M,
  formatLatLon,
  altitudeToZoom,
  haversineMetres,
  latLonToVector3,
} from '@roccovision/geospatial';

import type { CameraState } from '@roccovision/geospatial';

/** Human-readable altitude: km above 1 km, metres below. */
export function formatAltitude(metres: number): string {
  if (metres >= 1_000_000) return `${(metres / 1000).toLocaleString('en-GB', { maximumFractionDigits: 0 })} km`;
  if (metres >= 1000) return `${(metres / 1000).toFixed(metres >= 100_000 ? 0 : 1)} km`;
  return `${Math.round(metres)} m`;
}

/** Compass point for a bearing in degrees, for the telemetry readout. */
export function compassPoint(bearing: number): string {
  const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return points[Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16];
}

/** One-line telemetry string, used by the HUD and by the QA screenshots. */
export function telemetryLine(state: CameraState): string {
  const ns = state.lat >= 0 ? 'N' : 'S';
  const ew = state.lon >= 0 ? 'E' : 'W';
  return (
    `${Math.abs(state.lat).toFixed(4)}° ${ns}  ` +
    `${Math.abs(state.lon).toFixed(4)}° ${ew}  ` +
    `ALT ${formatAltitude(state.altitude)}  ` +
    `HDG ${compassPoint(state.bearing)}`
  );
}

/**
 * Attribution that must be visible whenever the vector map is on screen.
 * MapLibre renders its own control; this is the copy used elsewhere.
 */
export const MAP_ATTRIBUTION =
  '© OpenFreeMap © OpenMapTiles Data from OpenStreetMap';
