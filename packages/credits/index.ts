import raw from './sources.json';

export type CreditCategory =
  | 'framework'
  | '3d'
  | 'geospatial'
  | 'map-tiles'
  | 'data'
  | 'imagery'
  | 'pipeline'
  | 'testing'
  | 'tooling'
  | 'audio'
  | 'media';

export type CreditEntry = {
  id: string;
  name: string;
  category: CreditCategory;
  url: string;
  version: string;
  license: string;
  usage: string;
  attributionRequired: boolean;
  attributionText?: string;
  styleUrl?: string;
  notes?: string;
};

export type CreditsRegistry = {
  schemaVersion: number;
  verifiedOn: string;
  note: string;
  entries: CreditEntry[];
};

export const CREDITS = raw as CreditsRegistry;

export function byCategory(category: CreditCategory): CreditEntry[] {
  return CREDITS.entries.filter((e) => e.category === category);
}

/** Every attribution string that must be shown somewhere in the UI. */
export function requiredAttributions(): string[] {
  return CREDITS.entries
    .filter((e) => e.attributionRequired && e.attributionText)
    .map((e) => e.attributionText as string);
}

/** Entries that point at a public source repository. */
export function githubEntries(): CreditEntry[] {
  return CREDITS.entries.filter((e) => e.url.includes('github.com'));
}
