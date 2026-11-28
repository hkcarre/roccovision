/**
 * Real-world coordinates and geodesy helpers.
 *
 * PRIVACY NOTE
 * ------------
 * BADALONA_PUBLIC is a deliberately public, non-specific civic landmark area
 * (the seafront / Rambla district of Badalona). It is NOT the filming location
 * of the source footage and it is NOT a home address. No private location is
 * stored anywhere in this repository. See docs/LICENSING.md.
 */

export const EARTH_RADIUS_M = 6_371_008.8; // IUGG mean radius

export type LatLon = { lat: number; lon: number };

/** Public, approximate visual destination in central Badalona, Catalonia. */
export const BADALONA_PUBLIC: LatLon & { label: string; note: string } = {
  lat: 41.45,
  lon: 2.2474,
  label: 'Badalona, Catalonia, Spain',
  note:
    'Approximate public city-centre coordinate used as a visual destination only. ' +
    'Not the verified filming location.',
};

/** Named waypoints used by the descent. All are well-known public places. */
export const WAYPOINTS = {
  orbit: { lat: 20, lon: -10, label: 'Low Earth orbit' },
  europe: { lat: 48.5, lon: 9.0, label: 'Europe' },
  iberia: { lat: 40.2, lon: -3.7, label: 'Iberian Peninsula' },
  catalonia: { lat: 41.75, lon: 1.75, label: 'Catalonia' },
  barcelonaMetro: { lat: 41.42, lon: 2.18, label: 'Barcelona metropolitan area' },
  badalona: { lat: BADALONA_PUBLIC.lat, lon: BADALONA_PUBLIC.lon, label: BADALONA_PUBLIC.label },
} as const;

export const deg2rad = (d: number): number => (d * Math.PI) / 180;
export const rad2deg = (r: number): number => (r * 180) / Math.PI;

/** Clamp a latitude to the valid WGS84 range. */
export const clampLat = (lat: number): number => Math.max(-90, Math.min(90, lat));

/** Normalise a longitude into [-180, 180). */
export function normaliseLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180;
  if (Object.is(l, -0)) l = 0;
  return l;
}

export function isValidLatLon(p: LatLon): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lon) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lon >= -180 &&
    p.lon <= 180
  );
}

/**
 * Convert geodetic coordinates to right-handed Cartesian coordinates on a
 * sphere of `radius`, matching the Three.js equirectangular texture mapping
 * used by the globe (lon 0 towards +Z at the prime meridian).
 */
export function latLonToVector3(
  lat: number,
  lon: number,
  radius = 1,
): { x: number; y: number; z: number } {
  const phi = deg2rad(90 - lat);
  const theta = deg2rad(lon + 180);
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  };
}

/** Great-circle distance in metres (haversine). */
export function haversineMetres(a: LatLon, b: LatLon): number {
  const dLat = deg2rad(b.lat - a.lat);
  const dLon = deg2rad(b.lon - a.lon);
  const lat1 = deg2rad(a.lat);
  const lat2 = deg2rad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Spherical linear interpolation along the great circle between two points.
 * Used so the descent follows a geographically honest path rather than a
 * naive lat/lon lerp (which drifts badly at high latitudes).
 */
export function slerpLatLon(a: LatLon, b: LatLon, t: number): LatLon {
  const phi1 = deg2rad(a.lat);
  const lambda1 = deg2rad(a.lon);
  const phi2 = deg2rad(b.lat);
  const lambda2 = deg2rad(b.lon);

  const d =
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin((phi2 - phi1) / 2) ** 2 +
            Math.cos(phi1) * Math.cos(phi2) * Math.sin((lambda2 - lambda1) / 2) ** 2,
        ),
      ),
    );

  if (d < 1e-10) return { lat: a.lat, lon: a.lon };

  const A = Math.sin((1 - t) * d) / Math.sin(d);
  const B = Math.sin(t * d) / Math.sin(d);

  const x = A * Math.cos(phi1) * Math.cos(lambda1) + B * Math.cos(phi2) * Math.cos(lambda2);
  const y = A * Math.cos(phi1) * Math.sin(lambda1) + B * Math.cos(phi2) * Math.sin(lambda2);
  const z = A * Math.sin(phi1) + B * Math.sin(phi2);

  return {
    lat: rad2deg(Math.atan2(z, Math.sqrt(x * x + y * y))),
    lon: normaliseLon(rad2deg(Math.atan2(y, x))),
  };
}

/** Initial bearing in degrees from `a` to `b`. */
export function bearingDegrees(a: LatLon, b: LatLon): number {
  const phi1 = deg2rad(a.lat);
  const phi2 = deg2rad(b.lat);
  const dLambda = deg2rad(b.lon - a.lon);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (rad2deg(Math.atan2(y, x)) + 360) % 360;
}

/** Format a coordinate pair for on-screen display. */
export function formatLatLon(p: LatLon, precision = 4): string {
  const ns = p.lat >= 0 ? 'N' : 'S';
  const ew = p.lon >= 0 ? 'E' : 'W';
  return `${Math.abs(p.lat).toFixed(precision)}° ${ns}  ${Math.abs(p.lon).toFixed(precision)}° ${ew}`;
}

/**
 * Approximate web-mercator zoom level for a given camera altitude in metres,
 * assuming a ~60 degree vertical field of view and a 1024 px viewport.
 */
export function altitudeToZoom(altitudeM: number, viewportPx = 1024): number {
  const groundWidth = 2 * altitudeM * Math.tan(deg2rad(30));
  const metresPerPixel = groundWidth / viewportPx;
  const equatorMetresPerPixelAtZ0 = 156543.03392;
  return Math.log2(equatorMetresPerPixelAtZ0 / metresPerPixel);
}
