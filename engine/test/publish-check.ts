// Run by scripts/test-schema.sh: publishes a fixture dataset into the throwaway
// database twice (must be idempotent) and checks the rows landed.
import postgres from 'postgres';
import { runEngine } from '../src/run.ts';
import { loadProfile } from '../src/profile.ts';
import { publishToPostgres } from '../src/store/postgres.ts';
import { buildDigest } from '../src/digest.ts';
import type { Dataset, Http } from '../src/types.ts';
import { europePmcPage, openAlexPage, reporterPage, trialsPage } from './fixtures.ts';

const url = process.env.DATABASE_URL!;
const http: Http = async (u) =>
  structuredClone(u.includes('europepmc') ? (u.includes('cursorMark=END') ? { resultList: { result: [] } } : europePmcPage)
    : u.includes('openalex') ? openAlexPage : u.includes('clinicaltrials') ? trialsPage : reporterPage);

const profile = loadProfile('bpan');
const ds: Dataset = { works: {}, trials: {}, grants: {}, people: {}, organizations: {} };
const run = await runEngine({ profile, dataset: ds, http });
await publishToPostgres(url, profile, ds, run, buildDigest(profile, ds, run, true));
await publishToPostgres(url, profile, ds);

const sql = postgres(url, { max: 1 });
const [c] = await sql`select (select count(*) from works)::int w, (select count(*) from trials)::int t, (select count(*) from grants)::int g,
  (select count(*) from people)::int p, (select count(*) from disease_items where relevance = 'core')::int core,
  (select count(*) from work_authors)::int wa, (select count(*) from engine_runs)::int runs`;
await sql.end();
const expect = { w: 3, t: 1, g: 1, wa: 4, runs: 1 };
for (const [k, v] of Object.entries(expect)) if ((c as any)[k] !== v) throw new Error(`publish check: ${k}=${(c as any)[k]}, expected ${v}`);
console.log('publish check passed', c);
