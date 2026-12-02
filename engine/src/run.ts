import type { Collector, Dataset, DiseaseProfile, Http, Incoming, RunResult, SourceName } from './types.ts';
import { Merger } from './merge.ts';
import { approachesOf, makeRelevance, tagsOf } from './classify.ts';
import { collectEuropePmc } from './sources/europepmc.ts';
import { collectOpenAlex } from './sources/openalex.ts';
import { collectClinicalTrials } from './sources/clinicaltrials.ts';
import { collectNihReporter } from './sources/nihreporter.ts';

// Order matters a little: Europe PMC first (broadest), OpenAlex second (adds structured authors/institutions).
export const COLLECTORS: Record<SourceName, Collector> = {
  europepmc: collectEuropePmc,
  openalex: collectOpenAlex,
  clinicaltrials: collectClinicalTrials,
  nihreporter: collectNihReporter,
};

export async function runEngine(opts: {
  profile: DiseaseProfile;
  dataset: Dataset;
  http: Http;
  sources?: SourceName[];
  now?: Date;
  log?: (msg: string) => void;
}): Promise<RunResult> {
  const { profile, dataset, http } = opts;
  const log = opts.log ?? (() => {});
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const merger = new Merger(dataset, today);
  const relevance = makeRelevance(profile);
  const run: RunResult = {
    disease: profile.id, startedAt: now.toISOString(), finishedAt: '', stats: {},
    added: { works: [], trials: [], grants: [] }, changed: [], totals: {} as RunResult['totals'],
  };

  for (const source of opts.sources ?? (Object.keys(COLLECTORS) as SourceName[])) {
    let items: Incoming[];
    try {
      log(`→ ${source}`);
      items = await COLLECTORS[source](profile, http);
    } catch (e: any) {
      // One source failing never stops the others.
      run.stats[source] = { found: 0, added: 0, updated: 0, error: String(e?.message ?? e).slice(0, 300) };
      log(`  ✗ ${source}: ${run.stats[source]!.error}`);
      continue;
    }
    const st = { found: items.length, kept: 0, added: 0, updated: 0 };
    for (const item of items) {
      // Keep only items that actually name the disease (core) or its family. Passing mentions are noise.
      if (relevance(incomingText(item)) === 'mention') continue;
      st.kept++;
      const r = merger.add(item);
      if (r.added) { st.added++; run.added[`${item.type}s` as 'works' | 'trials' | 'grants'].push(r.id); }
      else if (r.updated) st.updated++;
      if (r.detail && item.type !== 'work') run.changed.push({ date: today, kind: item.type, id: r.id, change: 'updated', detail: r.detail });
    }
    run.stats[source] = st;
    log(`  ✓ ${source}: ${st.found} found, ${st.kept} relevant, ${st.added} new, ${st.updated} updated`);
  }

  classifyAll(profile, dataset);
  prune(dataset);
  run.finishedAt = new Date().toISOString();
  run.totals = {
    works: Object.keys(dataset.works).length, trials: Object.keys(dataset.trials).length, grants: Object.keys(dataset.grants).length,
    people: Object.keys(dataset.people).length, organizations: Object.keys(dataset.organizations).length,
  };
  return run;
}

function incomingText(item: Incoming): string {
  if (item.type === 'work') return `${item.data.title}\n${item.data.abstract ?? ''}`;
  if (item.type === 'trial') return `${item.data.title}\n${item.data.summary ?? ''}\n${item.data.conditions.join('; ')}`;
  return `${item.data.title}\n${item.data.abstract ?? ''}`;
}

/** Drop items that no longer qualify (e.g. after tightening rules), then people and orgs nothing points to. */
export function prune(ds: Dataset) {
  for (const c of ['works', 'trials', 'grants'] as const) {
    for (const [id, x] of Object.entries(ds[c])) if (x.relevance === 'mention') delete ds[c][id];
  }
  const people = new Set<string>();
  const orgs = new Set<string>();
  for (const w of Object.values(ds.works)) for (const a of w.authors) { people.add(a.personId); a.orgIds.forEach((o) => orgs.add(o)); }
  for (const t of Object.values(ds.trials)) { t.people.forEach((p) => people.add(p.personId)); if (t.sponsorOrgId) orgs.add(t.sponsorOrgId); }
  for (const g of Object.values(ds.grants)) { g.people.forEach((p) => people.add(p.personId)); if (g.orgId) orgs.add(g.orgId); }
  for (const id of Object.keys(ds.people)) if (!people.has(id)) delete ds.people[id];
  for (const p of Object.values(ds.people)) p.orgIds.forEach((o) => orgs.add(o));
  for (const id of Object.keys(ds.organizations)) if (!orgs.has(id)) delete ds.organizations[id];
}

/** Re-tag everything each run, so improved rules apply to old records too. */
export function classifyAll(profile: DiseaseProfile, ds: Dataset) {
  const relevance = makeRelevance(profile);
  for (const w of Object.values(ds.works)) {
    const text = `${w.title}\n${w.abstract ?? ''}`;
    w.relevance = relevance(text);
    w.approaches = approachesOf(text);
    w.tags = tagsOf(text);
  }
  for (const t of Object.values(ds.trials)) {
    const text = `${t.title}\n${t.summary ?? ''}\n${t.conditions.join('; ')}\n${t.interventions.map((i) => i.name).join('; ')}`;
    t.relevance = relevance(text);
    t.approaches = approachesOf(text);
    t.tags = tagsOf(text);
  }
  for (const g of Object.values(ds.grants)) {
    const text = `${g.title}\n${g.abstract ?? ''}`;
    g.relevance = relevance(text);
    g.approaches = approachesOf(text);
    g.tags = tagsOf(text);
  }
}
