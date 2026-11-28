import type { ObservationSet } from './schemas';

/**
 * Frame-grounded observations for the RoccoVision layer.
 *
 * PROVENANCE: produced by a multimodal review of frames extracted from the
 * original footage with ffmpeg (see assets/generated/ and
 * output/reports/contact-sheet.jpg). No local vision model was available in
 * the build environment (Ollama was not installed), so these were written by
 * a human-reviewable multimodal pass rather than an automated one, and every
 * entry is labelled accordingly. They are visual descriptions, not inferences
 * about what Rocco is thinking or feeling.
 */
export const ROCCO_OBSERVATIONS: ObservationSet = {
  schemaVersion: 1,
  source: {
    file: 'assets/source/rocco-original.mp4',
    durationSeconds: 19.5,
    fps: 30,
    width: 576,
    height: 1024,
  },
  analysis: {
    producedBy: 'Claude Opus 5 (multimodal frame review)',
    producedAt: '2026-11-22',
    method:
      'ffmpeg extracted a 1 fps contact sheet plus eleven key frames at fixed timestamps. ' +
      'Each frame was reviewed visually and only directly observable features were recorded.',
    disclaimer:
      'These are descriptions of what is visible in specific frames. Confidence values are a ' +
      'reviewer ordering aid, not calibrated probabilities. Nothing here should be read as a ' +
      'claim about the dog emotional state, intent or welfare. The comedic narration elsewhere ' +
      'in this project is fiction.',
  },

  observations: [
    {
      id: 'obs-subject-01',
      timestamp: 0.5,
      kind: 'subject',
      description:
        'A small long-coated dog with fawn and cream fur, consistent with a long-haired Chihuahua type, walking away from the camera.',
      confidence: 0.92,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-0.5.jpg',
      bbox: [0.22, 0.3, 0.42, 0.34],
    },
    {
      id: 'obs-equipment-01',
      timestamp: 2,
      kind: 'equipment',
      description:
        'A teal or petrol-blue harness is fitted around the chest and shoulders, with the strap visible across the upper back.',
      confidence: 0.9,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-2.jpg',
      bbox: [0.34, 0.34, 0.2, 0.12],
    },
    {
      id: 'obs-equipment-02',
      timestamp: 4,
      kind: 'equipment',
      description:
        'A pale blue flat lead runs from the harness towards the lower-left of frame, slack rather than taut for most of the clip.',
      confidence: 0.88,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-4.jpg',
    },
    {
      id: 'obs-body-01',
      timestamp: 6,
      kind: 'body_language',
      description:
        'The tail is carried high and plumed, curving up and over the back, with lighter cream fur at the tip.',
      confidence: 0.86,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-6.jpg',
      bbox: [0.18, 0.28, 0.24, 0.16],
    },
    {
      id: 'obs-loco-01',
      timestamp: 8,
      kind: 'locomotion',
      description:
        'Steady forward walking gait, moving away from the handler at a consistent pace, with no pauses or sitting in the sampled frames.',
      confidence: 0.84,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-8.jpg',
    },
    {
      id: 'obs-body-02',
      timestamp: 10,
      kind: 'body_language',
      description:
        'Head orientation shifts slightly between sampled frames, consistent with the dog looking around while walking.',
      confidence: 0.63,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-10.jpg',
    },
    {
      id: 'obs-env-01',
      timestamp: 12,
      kind: 'environment',
      description:
        'The ground is a paved public surface of large rectangular slabs laid in a diagonal pattern with dark joint lines.',
      confidence: 0.94,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-12.jpg',
    },
    {
      id: 'obs-env-02',
      timestamp: 14,
      kind: 'environment',
      description:
        'A metal railing with regular vertical bars appears along the upper-left edge of frame in several shots.',
      confidence: 0.81,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-14.jpg',
      bbox: [0.0, 0.0, 0.4, 0.18],
    },
    {
      id: 'obs-light-01',
      timestamp: 16,
      kind: 'lighting',
      description:
        'Bright direct sunlight casts a hard-edged shadow of the dog onto the paving, indicating clear daytime conditions.',
      confidence: 0.93,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-16.jpg',
    },
    {
      id: 'obs-camera-01',
      timestamp: 18,
      kind: 'camera',
      description:
        'Handheld portrait-orientation camera held high and angled down, framing the dog from above and behind - a handler point-of-view shot.',
      confidence: 0.89,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-18.jpg',
    },
    {
      id: 'obs-env-03',
      timestamp: 19,
      kind: 'environment',
      description:
        'A pale diagonal band crosses the lower-left of frame in the later shots, consistent with a kerb edge or painted line.',
      confidence: 0.58,
      provenance: 'multimodal-llm-review',
      evidenceFrame: 'assets/generated/frame-19.jpg',
    },
  ],

  uncertainties: [
    {
      id: 'unc-location',
      question: 'Where exactly was this filmed?',
      reason:
        'The footage contains no readable street signs, house numbers or landmarks, and carries no GPS metadata. ' +
        'The Badalona coordinates used in this project are a public city-centre reference point chosen for the ' +
        'visual descent, not a derived filming location.',
    },
    {
      id: 'unc-emotion',
      question: 'Is Rocco happy?',
      reason:
        'Emotional state cannot be read reliably from a short overhead clip. A high tail carriage is a posture, ' +
        'not a mood reading, and the face is not visible in this footage at all.',
    },
    {
      id: 'unc-breed',
      question: 'Is Rocco definitely a Chihuahua?',
      reason:
        'Coat, size and tail carriage are consistent with a long-haired Chihuahua type, but breed cannot be ' +
        'confirmed from video alone. Only the owner knows.',
    },
    {
      id: 'unc-time',
      question: 'What time of day is it?',
      reason:
        'The shadow is long and the light is warm, which is consistent with morning or late afternoon, but the ' +
        'sun direction cannot be resolved without a known compass bearing for the camera.',
    },
    {
      id: 'unc-distance',
      question: 'How far did Rocco walk?',
      reason:
        'There is no scale reference or camera calibration in the clip, so distance and speed cannot be measured ' +
        'from the footage.',
    },
  ],

  comedy: [
    {
      id: 'joke-01',
      timestamp: 2,
      line: 'Tactical harness: engaged. Colour: intimidating teal.',
      groundedIn: 'obs-equipment-01',
    },
    {
      id: 'joke-02',
      timestamp: 4,
      line: 'Lead tension: slack. The human is behaving.',
      groundedIn: 'obs-equipment-02',
    },
    {
      id: 'joke-03',
      timestamp: 6,
      line: 'Tail at full mast. Morale: operational.',
      groundedIn: 'obs-body-01',
    },
    {
      id: 'joke-04',
      timestamp: 10,
      line: 'Head turn logged. Something was almost suspicious.',
      groundedIn: 'obs-body-02',
    },
    {
      id: 'joke-05',
      timestamp: 12,
      line: 'Pavement integrity: inspected. Nine slabs cleared.',
      groundedIn: 'obs-env-01',
    },
    {
      id: 'joke-06',
      timestamp: 14,
      line: 'Perimeter railing identified. Fence remains a fence.',
      groundedIn: 'obs-env-02',
    },
    {
      id: 'joke-07',
      timestamp: 16,
      line: 'Shadow deployed. It is also very small.',
      groundedIn: 'obs-light-01',
    },
    {
      id: 'joke-08',
      timestamp: 18,
      line: 'Supervising the human from exactly one lead-length ahead.',
      groundedIn: 'obs-camera-01',
    },
  ],
};

/** Observations active within `window` seconds of `t`, nearest first. */
export function observationsAt(
  t: number,
  window = 2.2,
  set: ObservationSet = ROCCO_OBSERVATIONS,
) {
  return set.observations
    .filter((o) => Math.abs(o.timestamp - t) <= window)
    .sort((a, b) => Math.abs(a.timestamp - t) - Math.abs(b.timestamp - t));
}

/** The comedic beat closest to `t`, if one is within `window` seconds. */
export function comedyAt(t: number, window = 2.2, set: ObservationSet = ROCCO_OBSERVATIONS) {
  const near = set.comedy
    .filter((c) => Math.abs(c.timestamp - t) <= window)
    .sort((a, b) => Math.abs(a.timestamp - t) - Math.abs(b.timestamp - t));
  return near[0];
}
