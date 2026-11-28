/** Shared cinematic timeline types. Consumed by both the website and the video pipeline. */

export type GeoPoint = {
  /** Degrees, WGS84. */
  lat: number;
  /** Degrees, WGS84. */
  lon: number;
  /** Metres above the ellipsoid (camera altitude). */
  altitude: number;
};

export type CameraKeyframe = GeoPoint & {
  id: string;
  label: string;
  /** Normalised position in the overall descent, 0..1. */
  t: number;
  /** Camera pitch in degrees. -90 = straight down. */
  pitch?: number;
  /** Camera bearing in degrees, 0 = north. */
  bearing?: number;
};

export type TransitionKind =
  | 'none'
  | 'motion-blur-cut'
  | 'whip-pan'
  | 'luminance-dissolve'
  | 'portal'
  | 'match-cut';

export type RendererKind = 'globe' | 'map' | 'video' | 'composite';

export type SubtitleCue = {
  startMs: number;
  endMs: number;
  text: string;
};

export type SceneDefinition = {
  id: string;
  index: number;
  title: string;
  /** Scene length in milliseconds. */
  durationMs: number;
  /** Which renderer owns the frame during this scene. */
  renderer: RendererKind;
  /** Narrator line for this scene (spoken + captioned). */
  narration?: string;
  /** Large on-screen title. */
  overlayTitle?: string;
  /** Secondary on-screen line. */
  overlaySubtitle?: string;
  /** Named camera preset from the geospatial package. */
  cameraPreset?: string;
  /** Transition applied on entry to this scene. */
  transition?: TransitionKind;
  /** Range of the original source footage used, in seconds. */
  sourceVideoRange?: { start: number; end: number };
  /** Identifiers of HUD overlays to enable. */
  overlays?: string[];
  /** Audio bed intensity, 0..1, drives the generated score. */
  intensity?: number;
};

export type Timeline = {
  id: string;
  fps: number;
  scenes: SceneDefinition[];
};
