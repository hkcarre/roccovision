/**
 * Media constants and helpers for the website.
 *
 * The dimensions here are the MEASURED values from `ffprobe`, not the ones the
 * brief anticipated. The file is 1024x576 coded with a -90 degree display
 * matrix, which presents as 576x1024 portrait. Getting this wrong would
 * letterbox the footage incorrectly, so it is stated once and used everywhere.
 */
export const SOURCE = {
  src: '/media/rocco-original.mp4',
  poster: '/posters/rocco-poster.jpg',
  captions: '/media/roccovision.vtt',
  durationSeconds: 19.5,
  fps: 30,
  displayWidth: 576,
  displayHeight: 1024,
  get aspectRatio() {
    return this.displayWidth / this.displayHeight;
  },
} as const;

export const PHOTOS = {
  hero: {
    src: '/media/rocco-hero.jpg',
    alt: 'Rocco, a long-haired fawn Chihuahua with a cream plumed tail, standing on a tiled floor and looking up at the camera.',
  },
  dossier: {
    src: '/media/rocco-dossier.jpg',
    alt: 'Rocco sitting on a patterned blanket, looking directly at the camera with a notably unimpressed expression.',
  },
  extra: {
    src: '/media/rocco-extra.jpg',
    alt: 'A further photograph of Rocco supplied by his owner.',
  },
} as const;

/** Clamp a seek target into the clip, so a rounding error cannot stall playback. */
export function clampToSource(seconds: number): number {
  return Math.max(0, Math.min(seconds, SOURCE.durationSeconds - 1 / SOURCE.fps));
}

/** Snap a time to the nearest source frame boundary. */
export function snapToFrame(seconds: number): number {
  return Math.round(seconds * SOURCE.fps) / SOURCE.fps;
}

/**
 * The grade applied to the source footage.
 *
 * Deliberately gentle. The clip is 576 px wide and soft; sharpening or
 * aggressive contrast would invent detail that is not in the original, which
 * is exactly what this project promises not to do.
 */
export const FOOTAGE_GRADE = 'contrast(1.06) saturate(1.1) brightness(1.02)';

/** True when the browser can almost certainly play the H.264 source. */
export function canPlaySource(): boolean {
  if (typeof document === 'undefined') return true;
  const v = document.createElement('video');
  return v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') !== '';
}
