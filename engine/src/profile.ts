import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DiseaseProfile } from './types.ts';

export const ROOT = new URL('../../', import.meta.url).pathname;

export function loadProfile(id: string): DiseaseProfile {
  const p = JSON.parse(readFileSync(join(ROOT, 'diseases', `${id}.json`), 'utf8')) as DiseaseProfile;
  if (p.id !== id) throw new Error(`diseases/${id}.json has id "${p.id}"`);
  if (!p.search?.core?.length) throw new Error(`diseases/${id}.json needs search.core terms`);
  if (!p.relevance?.mustMention?.length) throw new Error(`diseases/${id}.json needs relevance.mustMention terms`);
  p.family ??= [];
  return p;
}

export function listProfiles(): string[] {
  return readdirSync(join(ROOT, 'diseases')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
}

/** "A" OR "B" OR ... — quoted for phrase search. */
export function orQuery(terms: string[]): string {
  return terms.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
}
