// Rule-based tagging. Fast, free, transparent. Claude-based extraction (stage,
// model system, key finding, program detection) layers on top later — see docs/ENGINE.md.
import type { Approach, DiseaseProfile, Relevance, WorkKind } from './types.ts';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Acronyms (all caps/digits) match case-sensitively so "SENDA" doesn't match Spanish "senda". */
function matcher(terms: string[]): (text: string) => boolean {
  const acr = terms.filter((t) => /^[A-Z0-9-]+$/.test(t));
  const words = terms.filter((t) => !/^[A-Z0-9-]+$/.test(t));
  const build = (list: string[], flags: string) =>
    list.length ? new RegExp(`(?<![A-Za-z0-9])(${list.map((t) => esc(t).replace(/[- ]/g, '[- ]?')).join('|')})(?![A-Za-z0-9])`, flags) : null;
  const a = build(acr, '');
  const w = build(words, 'i');
  return (text) => !!(a?.test(text) || w?.test(text));
}

export function makeRelevance(p: DiseaseProfile): (text: string) => Relevance {
  const amb = new Set(p.relevance.ambiguous ?? []);
  const strong = matcher(p.relevance.mustMention.filter((t) => !amb.has(t)));
  const weak = matcher([...amb]);
  const ctx = (p.relevance.context ?? []).map((c) => c.toLowerCase());
  const family = matcher(p.family);
  return (text) => {
    if (strong(text)) return 'core';
    if (weak(text) && ctx.some((c) => text.toLowerCase().includes(c))) return 'core';
    return family(text) ? 'family' : 'mention';
  };
}

const APPROACHES: [Approach, RegExp][] = [
  ['gene_replacement', /\b(gene (replacement|therapy|therapies|transfer|supplementation)|AAV-?\d*[- ](mediated|delivery|vector)|adeno-associated virus vector)/i],
  ['gene_editing', /\b(CRISPR|base edit\w*|prime edit\w*|gene edit\w*)/i],
  ['aso', /\b(antisense|ASOs?\b|oligonucleotide|splice-switching)/i],
  ['small_molecule', /\b(small[- ]molecule|drug repurpos\w*|compound screen\w*|drug screen\w*|deferiprone|chelat\w*|trehalose|rapamycin|spermidine|autophagy (inducer|activator|enhancer)s?)/i],
  ['cell_therapy', /\b(cell therapy|stem cell transplant\w*)/i],
  ['natural_history', /\b(natural history|registry|longitudinal|cohort)/i],
  ['biomarker', /\bbiomarkers?\b/i],
  ['diagnostic', /\b(diagnostic yield|exome sequencing|genome sequencing|newborn screening|misdiagnos\w*)/i],
  ['model_system', /\b(mouse model|mice|knock-?out|zebrafish|drosophila|iPSCs?|induced pluripotent|organoids?|yeast|C\. elegans|patient-derived (cells|fibroblasts))/i],
];

const TAGS: [string, RegExp][] = [
  ['seizures', /\b(seizure|epilep)\w*/i],
  ['iron', /\biron\b/i],
  ['autophagy', /\bautophag\w*/i],
  ['mri', /\b(MRI|magnetic resonance)\b/i],
  ['sleep', /\bsleep\b/i],
  ['movement', /\b(parkinsonism|dystonia|movement disorder)/i],
  ['development', /\b(developmental delay|intellectual disability|neurodevelopment\w*)/i],
];

export function approachesOf(text: string): Approach[] {
  return APPROACHES.filter(([, re]) => re.test(text)).map(([a]) => a);
}

export function tagsOf(text: string): string[] {
  return TAGS.filter(([, re]) => re.test(text)).map(([t]) => t);
}

/** Refine work kind from publication types reported by sources. */
export function kindFromPubTypes(kind: WorkKind, pubTypes: string[] = []): WorkKind {
  const t = pubTypes.map((x) => x.toLowerCase());
  if (t.some((x) => x.includes('case report'))) return 'case_report';
  if (t.some((x) => x === 'review' || x.includes('review-article') || x === 'systematic review')) return 'review';
  if (t.some((x) => x === 'preprint')) return 'preprint';
  return kind;
}
