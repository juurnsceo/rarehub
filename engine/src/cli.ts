// npm run engine -- --disease bpan [--sources europepmc,openalex] [--publish]
//   --disease   one profile from diseases/, or "all"
//   --sources   subset of collectors (default: all)
//   --publish   also push the dataset to Postgres (needs DATABASE_URL)
import { parseArgs } from 'node:util';
import { listProfiles, loadProfile } from './profile.ts';
import { loadDataset, saveDataset, saveRun } from './store/json.ts';
import { publishToPostgres } from './store/postgres.ts';
import { buildDigest } from './digest.ts';
import { runEngine, COLLECTORS } from './run.ts';
import { http } from './http.ts';
import type { SourceName } from './types.ts';

const { values } = parseArgs({
  options: {
    disease: { type: 'string', default: 'bpan' },
    sources: { type: 'string' },
    publish: { type: 'boolean', default: false },
  },
});

const diseases = values.disease === 'all' ? listProfiles() : [values.disease!];
const sources = values.sources?.split(',').map((s) => s.trim()) as SourceName[] | undefined;
for (const s of sources ?? []) if (!(s in COLLECTORS)) throw new Error(`Unknown source "${s}". Known: ${Object.keys(COLLECTORS).join(', ')}`);

let failed = false;
for (const id of diseases) {
  const profile = loadProfile(id);
  const dataset = loadDataset(id);
  const firstRun = Object.keys(dataset.works).length === 0;
  console.log(`\n${profile.shortName}: ${firstRun ? 'first full sweep' : 'update run'}`);
  const run = await runEngine({ profile, dataset, http, sources, log: console.log });
  const digest = buildDigest(profile, dataset, run, firstRun);
  saveDataset(id, dataset);
  saveRun(id, run, digest, firstRun);
  console.log(`  totals: ${JSON.stringify(run.totals)}`);
  if (Object.values(run.stats).every((s) => s?.error)) failed = true;

  if (values.publish) {
    if (!process.env.DATABASE_URL) throw new Error('--publish needs DATABASE_URL');
    await publishToPostgres(process.env.DATABASE_URL, profile, dataset, run, digest);
    console.log('  published to Postgres');
  }
}
if (failed) process.exit(1);
