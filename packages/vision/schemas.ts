/**
 * Schemas for the RoccoVision observation layer.
 *
 * HONESTY CONTRACT
 * ----------------
 * Every observation must be grounded in a specific timestamp of the source
 * footage and must carry the evidence frame that supports it. `confidence` is
 * a reviewer's subjective ordering aid, NOT a calibrated probability. Anything
 * that cannot be seen in the frame belongs in `uncertainties`, not in
 * `observations`. Comedic lines live in a separate field and are always
 * labelled as fiction in the UI.
 */

export type ObservationKind =
  | 'subject'
  | 'equipment'
  | 'body_language'
  | 'locomotion'
  | 'environment'
  | 'lighting'
  | 'camera';

/** How the observation was produced. Never blur these together. */
export type ObservationProvenance =
  | 'human-review'
  | 'multimodal-llm-review'
  | 'local-vision-model'
  | 'deterministic-ffmpeg';

export type Observation = {
  id: string;
  /** Seconds into the source footage. */
  timestamp: number;
  kind: ObservationKind;
  /** What is visible. Describe only what the frame supports. */
  description: string;
  /**
   * Reviewer's subjective confidence, 0..1. Ordering aid only.
   * This is NOT a calibrated statistical probability.
   */
  confidence: number;
  provenance: ObservationProvenance;
  /** Relative path to the frame that supports this observation. */
  evidenceFrame: string;
  /** Optional normalised bounding box [x, y, w, h] in 0..1 image space. */
  bbox?: [number, number, number, number];
};

export type Uncertainty = {
  id: string;
  /** The question a viewer might reasonably ask. */
  question: string;
  /** Why the footage cannot answer it. */
  reason: string;
};

export type ComedyBeat = {
  id: string;
  timestamp: number;
  line: string;
  /** The real observation this joke hangs on, for traceability. */
  groundedIn: string;
};

export type ObservationSet = {
  schemaVersion: 1;
  source: {
    file: string;
    durationSeconds: number;
    fps: number;
    width: number;
    height: number;
  };
  analysis: {
    producedBy: string;
    producedAt: string;
    method: string;
    /** Plain-language statement of what this analysis is and is not. */
    disclaimer: string;
  };
  observations: Observation[];
  uncertainties: Uncertainty[];
  comedy: ComedyBeat[];
};

const KINDS: ObservationKind[] = [
  'subject',
  'equipment',
  'body_language',
  'locomotion',
  'environment',
  'lighting',
  'camera',
];

const PROVENANCES: ObservationProvenance[] = [
  'human-review',
  'multimodal-llm-review',
  'local-vision-model',
  'deterministic-ffmpeg',
];

/**
 * Validate an observation set. Returns a list of human-readable errors;
 * an empty list means the set is valid. Used by the unit tests and by
 * `pipelines/validate`, so bad data can never reach the site or the film.
 */
export function validateObservationSet(data: unknown): string[] {
  const errors: string[] = [];
  const set = data as ObservationSet;

  if (!set || typeof set !== 'object') return ['Observation set is not an object.'];
  if (set.schemaVersion !== 1) errors.push('schemaVersion must be 1.');

  if (!set.source?.file) errors.push('source.file is required.');
  if (!(set.source?.durationSeconds > 0)) errors.push('source.durationSeconds must be positive.');

  if (!set.analysis?.producedBy) errors.push('analysis.producedBy is required.');
  if (!set.analysis?.disclaimer) errors.push('analysis.disclaimer is required.');

  if (!Array.isArray(set.observations)) {
    errors.push('observations must be an array.');
    return errors;
  }

  const seen = new Set<string>();
  for (const o of set.observations) {
    const where = `observation ${o?.id ?? '(no id)'}`;
    if (!o.id) errors.push(`${where}: id is required.`);
    if (seen.has(o.id)) errors.push(`${where}: duplicate id.`);
    seen.add(o.id);

    if (!Number.isFinite(o.timestamp) || o.timestamp < 0) {
      errors.push(`${where}: timestamp must be a non-negative number.`);
    } else if (set.source?.durationSeconds && o.timestamp > set.source.durationSeconds) {
      errors.push(`${where}: timestamp ${o.timestamp}s is beyond the source duration.`);
    }

    if (!KINDS.includes(o.kind)) errors.push(`${where}: unknown kind "${o.kind}".`);
    if (!PROVENANCES.includes(o.provenance)) {
      errors.push(`${where}: unknown provenance "${o.provenance}".`);
    }
    if (!o.description || o.description.trim().length < 8) {
      errors.push(`${where}: description is missing or too short.`);
    }
    if (!(o.confidence >= 0 && o.confidence <= 1)) {
      errors.push(`${where}: confidence must be between 0 and 1.`);
    }
    if (!o.evidenceFrame) {
      errors.push(`${where}: evidenceFrame is required - every claim needs a frame.`);
    }
    if (o.bbox) {
      if (o.bbox.length !== 4 || o.bbox.some((n) => !Number.isFinite(n) || n < 0 || n > 1)) {
        errors.push(`${where}: bbox must be four numbers in 0..1.`);
      }
    }
  }

  if (!Array.isArray(set.uncertainties)) {
    errors.push('uncertainties must be an array (an empty one is allowed, but it must exist).');
  }

  if (Array.isArray(set.comedy)) {
    for (const beat of set.comedy) {
      if (!seen.has(beat.groundedIn)) {
        errors.push(`comedy ${beat.id}: groundedIn "${beat.groundedIn}" is not a known observation.`);
      }
    }
  }

  return errors;
}
