import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runEngine } from '../src/run.ts';
import { loadProfile } from '../src/profile.ts';
import { buildDigest } from '../src/digest.ts';
import { loadDataset, saveDataset, saveRun } from '../src/store/json.ts';
import { personNameKey } from '../src/ids.ts';
import { fromInvertedIndex } from '../src/sources/openalex.ts';
import type { Dataset, Http } from '../src/types.ts';
import { europePmcPage, openAlexPage, reporterPage, trialsPage } from './fixtures.ts';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const empty = (): Dataset => ({ works: {}, trials: {}, grants: {}, people: {}, organizations: {} });

function fakeHttp(pages = { epmc: europePmcPage, oa: openAlexPage, ct: trialsPage, rep: reporterPage }): Http {
  return async (url) => {
    if (url.includes('europepmc')) return url.includes('cursorMark=END') ? { nextCursorMark: 'END', resultList: { result: [] } } : clone(pages.epmc);
    if (url.includes('openalex')) return clone(pages.oa);
    if (url.includes('clinicaltrials')) return clone(pages.ct);
    if (url.includes('reporter')) return clone(pages.rep);
    throw new Error('unexpected ' + url);
  };
}

const profile = loadProfile('bpan');

test('first run collects, dedupes across sources and links people', async () => {
  const ds = empty();
  const run = await runEngine({ profile, dataset: ds, http: fakeHttp(), now: new Date('2026-12-02T12:00:00Z') });

  // Same paper from Europe PMC + OpenAlex (DOI case differs) → one record
  assert.equal(Object.keys(ds.works).length, 3);
  const gt = Object.values(ds.works).find((w) => w.doi === '10.1000/bpan.gt.2024')!;
  assert.deepEqual(gt.sources.sort(), ['europepmc', 'openalex']);
  assert.equal(gt.openalexId, 'W111');
  assert.equal(gt.title.includes('<i>'), false);

  // OpenAlex structured authors replaced the free-text ones, with institutions
  assert.equal(gt.authors.length, 2);
  const hay = ds.people[gt.authors[0].personId];
  assert.equal(hay.fullName, 'Susan J. Hayflick');
  assert.equal(hay.orcid, '0000-0001-0000-0001');
  assert.equal(ds.organizations[hay.orgIds[0]].rorId, '009avj582');

  // The same person shows up as trial PI and NIH grant PI → still one person
  const hays = Object.values(ds.people).filter((p) => /hayflick/i.test(p.fullName));
  assert.equal(hays.length, 1, hays.map((h) => h.fullName).join(' | '));
  assert.deepEqual(hays[0].roles.sort(), ['investigator', 'researcher']);
  assert.equal(hays[0].nihProfileId, '777');

  // "OREGON HEALTH & SCIENCE UNIVERSITY" (NIH) and OpenAlex's OHSU are one organization
  assert.equal(Object.values(ds.organizations).filter((o) => /oregon health/i.test(o.name)).length, 1);

  // Relevance + approach tagging
  assert.equal(gt.relevance, 'core');
  assert.ok(gt.approaches.includes('gene_replacement'));
  assert.ok(gt.approaches.includes('model_system'));
  assert.ok(gt.tags.includes('seizures'));
  const review = Object.values(ds.works).find((w) => w.pmid === '30000003')!;
  assert.equal(review.kind, 'review');
  assert.equal(review.relevance, 'family'); // NBIA but not BPAN; "senda" must not count as SENDA
  const pre = Object.values(ds.works).find((w) => w.kind === 'preprint')!;
  assert.ok(pre.approaches.includes('natural_history'));

  const trial = Object.values(ds.trials)[0];
  assert.equal(trial.startDate, '2026-01-01');
  assert.ok(trial.approaches.includes('small_molecule'));
  assert.equal(ds.organizations[trial.sponsorOrgId!].kind, 'company');

  assert.equal(run.added.works.length, 3);
  assert.equal(run.stats.europepmc!.found, 3);
});

test('second run only reports what is new, and keeps first-seen dates', async () => {
  const ds = empty();
  await runEngine({ profile, dataset: ds, http: fakeHttp(), now: new Date('2026-12-01T12:00:00Z') });
  const before = Object.keys(ds.works).length;

  const epmc = clone(europePmcPage);
  epmc.resultList.result.push({
    id: '30000009', source: 'MED', pmid: '30000009', doi: '10.1000/new', title: 'Antisense oligonucleotides for WDR45 splice variants',
    abstractText: 'ASO rescue in patient-derived fibroblasts.', authorList: { author: [] }, journalInfo: { journal: { title: 'Nat Med' } },
    firstPublicationDate: '2026-12-01', isOpenAccess: 'N', pubTypeList: { pubType: ['Journal Article'] },
  } as any);
  const run = await runEngine({ profile, dataset: ds, http: fakeHttp({ epmc, oa: openAlexPage, ct: trialsPage, rep: reporterPage }), now: new Date('2026-12-02T12:00:00Z') });

  assert.equal(Object.keys(ds.works).length, before + 1);
  assert.equal(run.added.works.length, 1);
  assert.equal(run.added.trials.length, 0);
  const aso = ds.works[run.added.works[0]];
  assert.ok(aso.approaches.includes('aso'));
  assert.equal(aso.firstSeenAt, '2026-12-02');
  assert.equal(Object.values(ds.works).find((w) => w.pmid === '30000001')!.firstSeenAt, '2026-12-01');

  const digest = buildDigest(profile, ds, run, false);
  assert.match(digest, /Antisense oligonucleotides/);
  assert.doesNotMatch(digest, /AAV9-mediated/);
});

test('one failing source does not stop the run', async () => {
  const ds = empty();
  const base = fakeHttp();
  const http: Http = async (url, init) => { if (url.includes('openalex')) throw new Error('boom'); return base(url, init); };
  const run = await runEngine({ profile, dataset: ds, http });
  assert.equal(run.stats.openalex!.error, 'boom');
  assert.equal(run.stats.europepmc!.found, 3);
  assert.equal(Object.keys(ds.trials).length, 1);
});

test('json store round-trips and writes a digest', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rarehub-'));
  const ds = empty();
  const run = await runEngine({ profile, dataset: ds, http: fakeHttp() });
  saveDataset('bpan', ds, root);
  saveRun('bpan', run, buildDigest(profile, ds, run, true), true, root);
  const again = loadDataset('bpan', root);
  assert.deepEqual(again, clone(ds));
  assert.ok(existsSync(join(root, 'data/bpan/LATEST.md')));
  assert.match(readFileSync(join(root, 'data/bpan/LATEST.md'), 'utf8'), /First full sweep/);
});

test('name keys bridge source formats', () => {
  assert.equal(personNameKey('Hayflick SJ'), 'hayflick|s');
  assert.equal(personNameKey('Susan J. Hayflick'), 'hayflick|s');
  assert.equal(personNameKey('SUSAN J HAYFLICK', 'SUSAN', 'HAYFLICK'), 'hayflick|s');
  assert.equal(personNameKey('Hayflick, Susan'), 'hayflick|s');
  assert.equal(fromInvertedIndex({ b: [1], a: [0] }), 'a b');
});

test('passing mentions are dropped, and old ones pruned with their orphan people', async () => {
  const ds = empty();
  const epmc = clone(europePmcPage);
  epmc.resultList.result.push({
    id: '30000077', source: 'MED', pmid: '30000077', doi: '10.1000/als', title: 'ALS biomarkers in a large cohort',
    abstractText: 'Unrelated to iron disorders.', authorList: { author: [{ fullName: 'Nobody N', firstName: 'N', lastName: 'Nobody' }] },
    firstPublicationDate: '2025-01-01', pubTypeList: { pubType: ['Journal Article'] },
  } as any);
  const run = await runEngine({ profile, dataset: ds, http: fakeHttp({ epmc, oa: openAlexPage, ct: trialsPage, rep: reporterPage }) });
  assert.equal(run.stats.europepmc!.found, 4);
  assert.equal(run.stats.europepmc!.kept, 3);
  assert.ok(!Object.values(ds.works).some((w) => w.pmid === '30000077'));
  assert.ok(!Object.values(ds.people).some((p) => p.fullName.startsWith('Nobody')));

  // An old "mention" record already in the dataset is pruned on the next run
  const stale = Object.values(ds.works)[0];
  stale.title = 'Something else'; stale.abstract = 'no match'; stale.doi = '10.9/x'; stale.pmid = undefined; stale.openalexId = undefined; stale.pmcid = undefined;
  ds.works[stale.id] = stale;
  const { classifyAll, prune } = await import('../src/run.ts');
  classifyAll(profile, ds); prune(ds);
  assert.equal(ds.works[stale.id], undefined);
});

test('ambiguous acronyms need context; encoded HTML in titles is cleaned', async () => {
  const { makeRelevance } = await import('../src/classify.ts');
  const rel = makeRelevance(profile);
  assert.equal(rel('Antibiotic stewardship: BPAN prescribing in outpatients'), 'mention');
  assert.equal(rel('Seizures in BPAN: a cohort'), 'core');
  const { parseEuropePmc } = await import('../src/sources/europepmc.ts');
  const [w] = parseEuropePmc({ resultList: { result: [{ id: '1', source: 'MED', title: 'Tau in &lt;i&gt;WDR45&lt;/i&gt;-related disease.' }] } }) as any;
  assert.equal(w.data.title, 'Tau in WDR45-related disease');
});

test('trial status changes are reported as updates in the feed', async () => {
  const ds = empty();
  await runEngine({ profile, dataset: ds, http: fakeHttp(), now: new Date('2026-12-01T12:00:00Z') });
  const ct = clone(trialsPage);
  ct.studies[0].protocolSection.statusModule.overallStatus = 'ACTIVE_NOT_RECRUITING';
  const run = await runEngine({ profile, dataset: ds, http: fakeHttp({ epmc: europePmcPage, oa: openAlexPage, ct, rep: reporterPage }), now: new Date('2026-12-02T12:00:00Z') });
  assert.equal(run.changed.length, 1);
  assert.deepEqual(run.changed[0].detail, ['Status: recruiting → active not recruiting']);
  assert.equal(ds.trials[run.changed[0].id!].lastChangedAt, '2026-12-02');
  const { changesFor } = await import('../src/store/json.ts');
  const feed = changesFor(run, false);
  assert.equal(feed[0].change, 'updated');
  assert.equal(changesFor(run, true)[0].kind, 'sweep');
});
