// Identity resolution: the same paper, person or institution arrives from several
// sources under different identifiers. The merger matches on ANY known identifier,
// keeps one record, and fills in whatever the new source adds.
import type { Dataset, Incoming, Org, OrgDraft, Person, PersonDraft, SourceName, Work } from './types.ts';
import { normText, personNameKey, uuidFor } from './ids.ts';
import { kindFromPubTypes } from './classify.ts';

type Coll = keyof Dataset;
export interface MergeOutcome { id: string; added: boolean; updated: boolean; detail?: string[] }

/** Fields people care about when they change. */
const WATCH: Record<string, [string, string][]> = {
  trials: [['status', 'Status'], ['phases', 'Phase'], ['completionDate', 'Completion date']],
  grants: [['fiscalYear', 'Funded through FY'], ['amount', 'Amount'], ['endDate', 'End date']],
};
const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v === undefined || v === null || v === '' ? '—' : String(v)).replace(/_/g, ' ').toLowerCase();

export class Merger {
  private index: Record<Coll, Map<string, string>> = {
    works: new Map(), trials: new Map(), grants: new Map(), people: new Map(), organizations: new Map(),
  };

  constructor(readonly ds: Dataset, readonly today: string) {
    for (const w of Object.values(ds.works)) this.reg('works', w.id, workKeys(w));
    for (const t of Object.values(ds.trials)) this.reg('trials', t.id, [`nct:${t.nctId}`]);
    for (const g of Object.values(ds.grants)) this.reg('grants', g.id, [`grant:${g.projectNum}`]);
    for (const p of Object.values(ds.people)) this.reg('people', p.id, personKeys(p));
    for (const o of Object.values(ds.organizations)) this.reg('organizations', o.id, orgKeys(o));
  }

  private reg(c: Coll, id: string, keys: string[]) { for (const k of keys) if (!this.index[c].has(k)) this.index[c].set(k, id); }
  private find(c: Coll, keys: string[]) { for (const k of keys) { const id = this.index[c].get(k); if (id) return id; } }

  // ── Organizations ─────────────────────────────────────────────────────
  org(d: OrgDraft): string {
    const keys = orgKeys(d);
    let id = this.find('organizations', keys);
    if (!id) {
      id = uuidFor('org', keys[0]);
      this.ds.organizations[id] = { id, name: d.name, kind: d.kind ?? guessOrgKind(d.name) };
    }
    const o = this.ds.organizations[id];
    fill(o, { country: d.country, city: d.city || undefined, rorId: d.rorId, openalexId: d.openalexId });
    if (o.kind === 'other' && d.kind && d.kind !== 'other') o.kind = d.kind;
    this.reg('organizations', id, orgKeys(o));
    return id;
  }

  // ── People ────────────────────────────────────────────────────────────
  person(d: PersonDraft, role: string): string {
    const orgIds = d.orgs.filter((o) => o.name).map((o) => this.org(o));
    const keys = personKeys(d);
    if (!keys.length) keys.push(`raw:${normText(d.fullName)}`);
    let id = this.find('people', keys);
    if (!id) {
      id = uuidFor('person', keys[0]);
      this.ds.people[id] = { id, fullName: d.fullName, orgIds: [], roles: [] };
    }
    const p = this.ds.people[id];
    fill(p, { orcid: d.orcid, openalexId: d.openalexId, nihProfileId: d.nihProfileId });
    // Prefer the fuller spelling of a name ("Susan J. Hayflick" over "Hayflick SJ")
    if (d.fullName.length > p.fullName.length && !/^[^ ]+ [A-Z]{1,3}$/.test(d.fullName)) p.fullName = d.fullName;
    p.orgIds = union(p.orgIds, orgIds);
    p.roles = union(p.roles, [role]);
    this.reg('people', id, personKeys(p));
    return id;
  }

  // ── Records ───────────────────────────────────────────────────────────
  add(inc: Incoming): MergeOutcome {
    if (inc.type === 'work') return this.addWork(inc);
    if (inc.type === 'trial') {
      const keys = [`nct:${inc.data.nctId}`];
      const sponsorOrgId = inc.sponsor ? this.org(inc.sponsor) : undefined;
      const people = inc.people.map((d) => ({ personId: this.person(d, 'investigator'), role: d.role }));
      return this.upsert('trials', keys, 'trial', inc.source, { ...inc.data, sponsorOrgId, people });
    }
    const keys = [`grant:${inc.data.projectNum}`];
    const orgId = inc.org ? this.org(inc.org) : undefined;
    const people = inc.people.map((d) => ({ personId: this.person(d, 'researcher'), role: d.role }));
    return this.upsert('grants', keys, 'grant', inc.source, { ...inc.data, orgId, people });
  }

  private addWork(inc: Extract<Incoming, { type: 'work' }>): MergeOutcome {
    const keys = [...workKeys(inc.data), `src:${inc.source}:${inc.sourceId}`];
    const id = this.find('works', keys);
    const existing = id ? this.ds.works[id] : undefined;
    // Structured authors (OpenAlex) replace free-text ones; otherwise keep the first list we got.
    const takeAuthors = !existing || existing.authors.length === 0 || (inc.source === 'openalex' && !existing.sources.includes('openalex'));
    const authors = takeAuthors
      ? inc.authors.map((d, i) => ({ personId: this.person(d, 'researcher'), position: i + 1, orgIds: d.orgs.filter((o) => o.name).map((o) => this.org(o)) }))
      : undefined;
    const kind = kindFromPubTypes(existing?.kind ?? inc.data.kind, inc.pubTypes);
    return this.upsert('works', keys, 'work', inc.source, { ...inc.data, kind, ...(authors ? { authors } : {}) }, true);
  }

  private upsert(c: 'works' | 'trials' | 'grants', keys: string[], ns: string, source: SourceName, data: any, keepKind = false): MergeOutcome {
    let id = this.find(c, keys);
    const coll = this.ds[c] as Record<string, any>;
    if (!id) {
      id = uuidFor(ns, keys[0]);
      coll[id] = { id, ...data, sources: [source], relevance: 'mention', approaches: [], tags: [], firstSeenAt: this.today };
      if (c === 'works' && !coll[id].authors) coll[id].authors = [];
      this.reg(c, id, c === 'works' ? [...workKeys(coll[id]), ...keys] : keys);
      return { id, added: true, updated: false };
    }
    const rec = coll[id];
    const before = JSON.stringify(rec);
    const watched = (WATCH[c] ?? []).map(([k]) => JSON.stringify(rec[k]));
    fill(rec, data);
    if (keepKind && data.kind) rec.kind = data.kind;
    if (data.authors) rec.authors = data.authors;
    // Trials and grants change over time (status, dates, amounts) — latest wins.
    if (c !== 'works') for (const [k, v] of Object.entries(data)) if (v !== undefined && !(Array.isArray(v) && v.length === 0)) rec[k] = v;
    rec.sources = union(rec.sources, [source]);
    this.reg(c, id, c === 'works' ? [...workKeys(rec), ...keys] : keys);
    const detail = (WATCH[c] ?? []).flatMap(([k, label], i) =>
      JSON.stringify(rec[k]) !== watched[i] && watched[i] !== undefined ? [`${label}: ${show(JSON.parse(watched[i]))} → ${show(rec[k])}`] : []);
    if (detail.length) rec.lastChangedAt = this.today;
    return { id, added: false, updated: JSON.stringify(rec) !== before, detail: detail.length ? detail : undefined };
  }
}

// ── keys ────────────────────────────────────────────────────────────────
function workKeys(w: Partial<Work>): string[] {
  return [w.doi && `doi:${w.doi}`, w.pmid && `pmid:${w.pmid}`, w.pmcid && `pmcid:${w.pmcid}`, w.openalexId && `oa:${w.openalexId}`]
    .filter(Boolean) as string[];
}
function personKeys(p: Partial<Person> & Partial<PersonDraft>): string[] {
  const nk = personNameKey(p.fullName ?? '', p.first, p.last);
  return [p.orcid && `orcid:${p.orcid}`, p.openalexId && `oa:${p.openalexId}`, p.nihProfileId && `nih:${p.nihProfileId}`, nk && `name:${nk}`]
    .filter(Boolean) as string[];
}
function orgKeys(o: Partial<Org>): string[] {
  return [o.rorId && `ror:${o.rorId}`, o.openalexId && `oa:${o.openalexId}`, o.name && `name:${normText(o.name).replace(/^the /, '')}`]
    .filter(Boolean) as string[];
}

function guessOrgKind(name: string): Org['kind'] {
  if (/universit|college|institute of technology|school of medicine/i.test(name)) return 'university';
  if (/hospital|medical center|clinic|children's|health system/i.test(name)) return 'hospital';
  if (/foundation|association|alliance|society/i.test(name)) return 'foundation';
  if (/\b(inc|llc|ltd|gmbh|therapeutics|pharma\w*|bio\w*)\b/i.test(name)) return 'company';
  if (/national institute|\bNIH\b|ministry|department of/i.test(name)) return 'government';
  return 'other';
}

/** Copy fields that are missing on target. */
function fill(target: any, src: any) {
  for (const [k, v] of Object.entries(src)) {
    if (v === undefined || v === null || v === '') continue;
    if (target[k] === undefined || target[k] === null || target[k] === '' || (Array.isArray(target[k]) && target[k].length === 0)) target[k] = v;
  }
}
const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];
