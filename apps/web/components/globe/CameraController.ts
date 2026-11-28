import * as THREE from 'three';
import { latLonToVector3, EARTH_RADIUS_M } from '@roccovision/geospatial';
import type { CameraState } from '@roccovision/geospatial';

/** Scene units: the globe has radius 1, so 1 unit == EARTH_RADIUS_M metres. */
export const GLOBE_RADIUS = 1;
export const metresToUnits = (m: number): number => m / EARTH_RADIUS_M;

/**
 * Places a perspective camera for a geographic camera state.
 *
 * The camera sits on the ray from the Earth centre through the target
 * coordinate, lifted by the altitude, then tilted back along the local
 * north-ish direction by `pitch` so the horizon enters frame as we descend.
 * This is what turns a flat top-down zoom into a cinematic approach.
 */
export function applyCameraState(
  camera: THREE.PerspectiveCamera,
  state: CameraState,
  lookTarget = new THREE.Vector3(0, 0, 0),
): void {
  const surface = latLonToVector3(state.lat, state.lon, GLOBE_RADIUS);
  const surfaceVec = new THREE.Vector3(surface.x, surface.y, surface.z);

  // Local frame at the target point.
  const up = surfaceVec.clone().normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  let north = worldUp.clone().sub(up.clone().multiplyScalar(worldUp.dot(up)));
  if (north.lengthSq() < 1e-8) north = new THREE.Vector3(0, 0, 1);
  north.normalize();
  const east = new THREE.Vector3().crossVectors(north, up).normalize();

  // Rotate the "back off" direction around the local up by the bearing.
  const bearingRad = THREE.MathUtils.degToRad(state.bearing);
  const backDir = north
    .clone()
    .multiplyScalar(Math.cos(bearingRad))
    .add(east.clone().multiplyScalar(Math.sin(bearingRad)))
    .normalize();

  const altitudeUnits = metresToUnits(state.altitude);

  // pitch -90 = straight overhead; shallower pitches pull the camera back.
  const pitchRad = THREE.MathUtils.degToRad(Math.abs(state.pitch));
  const vertical = Math.sin(pitchRad);
  const horizontal = Math.cos(pitchRad);

  const position = surfaceVec
    .clone()
    .add(up.clone().multiplyScalar(altitudeUnits * vertical))
    .add(backDir.clone().multiplyScalar(-altitudeUnits * horizontal));

  camera.position.copy(position);

  // Look slightly ahead of the target as we get low, so the descent leads the eye.
  const leadFactor = THREE.MathUtils.clamp(1 - altitudeUnits * 40, 0, 1);
  const aim = surfaceVec
    .clone()
    .add(backDir.clone().multiplyScalar(altitudeUnits * horizontal * 0.25 * leadFactor));
  lookTarget.copy(aim);

  camera.up.copy(up);
  camera.lookAt(aim);

  // Near/far must track altitude or we lose depth precision at street level.
  camera.near = Math.max(altitudeUnits * 0.005, 1e-6);
  camera.far = 100;
  camera.updateProjectionMatrix();
}

/** A slow idle orbit used before the journey begins. */
export function idleOrbit(camera: THREE.PerspectiveCamera, timeSec: number, distance = 3.1): void {
  const angle = timeSec * 0.045;
  camera.position.set(
    Math.sin(angle) * distance,
    Math.sin(timeSec * 0.02) * 0.45 + 0.35,
    Math.cos(angle) * distance,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  camera.near = 0.01;
  camera.far = 100;
  camera.updateProjectionMatrix();
}
