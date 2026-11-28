import { sceneStartMs } from '@roccovision/timeline';
import { sampleDescent, type CameraState } from '@roccovision/geospatial';

/**
 * Where the globe stops and the vector map takes over.
 *
 * 0.76 on the descent curve is roughly 365 km. That is where the Blue Marble
 * texture stops carrying useful detail: at 5400x2700 for the whole globe, one
 * texel is about 7 km, so by 180 km the frame is a brown wash and by 50 km it
 * is open Mediterranean dark enough that the automated QA flagged it as black
 * frames. The vector map has real detail from here all the way to the street,
 * so it takes over while the globe still reads as a coastline.
 */
export const GLOBE_HANDOVER_T = 0.76;

/** The globe holds a wide orbital view for this long before the fall starts. */
const HOLD_MS = 2600;

/**
 * The single descent calculation.
 *
 * Both the camera and the telemetry readout derive from this. They were
 * computed separately at one point and drifted: the HUD cheerfully reported
 * "ALT 900 m" while the camera was actually at 52 km. One function, one
 * answer.
 */
export function descentAt(ms: number): number {
  const start = sceneStartMs('universe');
  const end = sceneStartMs('badalona') + 8000;
  const span = end - start;
  const raw = (ms - start - HOLD_MS) / (span - HOLD_MS);
  return Math.max(0, Math.min(1, raw)) * GLOBE_HANDOVER_T;
}

/**
 * Where the street scene begins: the Barcelona metropolitan keyframe, 46 km.
 *
 * This deliberately does NOT continue from GLOBE_HANDOVER_T. At 0.76 the
 * descent is still geographically inland - the first cut put "He controls
 * these streets" over farmland near Vacarisses, 35 km from Badalona, because
 * the great-circle path had not reached the coast yet. Position matters more
 * than altitude continuity here, and a dissolve between two scenes is a cut,
 * not a camera move, so the jump is invisible and the scene is about the city
 * it claims to be about.
 */
export const MAP_START_T = 0.88;

/** Descent t for the street-level scene: Barcelona metro down to Badalona. */
export function streetDescentAt(progress: number): number {
  return MAP_START_T + Math.max(0, Math.min(1, progress)) * (1 - MAP_START_T);
}

/** Camera state for whichever renderer currently owns the frame. */
export function telemetryFor(
  renderer: string,
  ms: number,
  progress: number,
): CameraState | null {
  if (renderer === 'globe') return sampleDescent(descentAt(ms));
  if (renderer === 'map') return sampleDescent(streetDescentAt(progress));
  return null;
}
