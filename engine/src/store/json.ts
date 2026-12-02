// The dataset lives as plain JSON in data/<disease>/ and is committed to git on
// every run. That gives a free, permanent history of what was found and when.
// Postgres (Supabase) is a published copy — see store/postgres.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Change, Dataset, RunResult } from '../types.ts';
import { ROOT } from '../profile.ts';

const FILES: (keyof Dataset)[] = ['works', 'trials', 'grants', 'people', 'organizations'];

export const dataDir = (disease: string, root = ROOT) => join(root, 'data', disease);

export function loadDataset(disease: string, root = ROOT): Dataset {
  const dir = dataDir(disease, root);
  const ds = {} as Dataset;
  for (const f of FILES) {
    const file = join(dir, `${f}.json`);
    const list: any[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
    (ds as any)[f] = Object.fromEntries(list.map((x) => [x.id, x]));
  }
  return ds;
}

export function saveDataset(disease: string, ds: Dataset, root = ROOT) {
  const dir = dataDir(disease, root);
  mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    // Stable order (newest first, then id) keeps git diffs small and readable.
    const list = Object.values(ds[f]).sort((a: any, b: any) =>
      (b.publishedOn ?? b.lastUpdate ?? b.startDate ?? '').localeCompare(a.publishedOn ?? a.lastUpdate ?? a.startDate ?? '') || a.id.localeCompare(b.id));
    writeFileSync(join(dir, `${f}.json`), JSON.stringify(list, null, 1) + '\n');
  }
}

/** The "what's new" feed: newest first, capped. A first run is one 'sweep' line, not hundreds of 'new' lines. */
export function changesFor(run: RunResult, firstRun: boolean): Change[] {
  const date = run.startedAt.slice(0, 10);
  if (firstRun) return [{ date, kind: 'sweep', change: 'sweep', detail: [`${run.totals.works} papers, ${run.totals.trials} trials, ${run.totals.grants} grant${run.totals.grants === 1 ? '' : 's'}`] }];
  return [
    ...run.added.trials.map((id): Change => ({ date, kind: 'trial', id, change: 'new' })),
    ...run.changed,
    ...run.added.grants.map((id): Change => ({ date, kind: 'grant', id, change: 'new' })),
    ...run.added.works.map((id): Change => ({ date, kind: 'work', id, change: 'new' })),
  ];
}

export function saveRun(disease: string, run: RunResult, digest: string, firstRun = false, root = ROOT) {
  const dir = dataDir(disease, root);
  mkdirSync(join(dir, 'digests'), { recursive: true });
  const feedFile = join(dir, 'changes.json');
  const feed: Change[] = existsSync(feedFile) ? JSON.parse(readFileSync(feedFile, 'utf8')) : [];
  writeFileSync(feedFile, JSON.stringify([...changesFor(run, firstRun), ...feed].slice(0, 1500), null, 1) + '\n');
  appendFileSync(join(dir, 'runs.jsonl'), JSON.stringify({ ...run, added: undefined, changed: undefined, addedCount: countAdded(run), changedCount: run.changed.length }) + '\n');
  writeFileSync(join(dir, 'digests', `${run.startedAt.slice(0, 10)}.md`), digest);
  writeFileSync(join(dir, 'LATEST.md'), digest);
}

const countAdded = (r: RunResult) => ({ works: r.added.works.length, trials: r.added.trials.length, grants: r.added.grants.length });
