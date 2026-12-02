// Publishes the dataset to Postgres (Supabase). Idempotent: every row is upserted
// by its stable id, so it can run after every engine run.
// Needs DATABASE_URL (Supabase → Project settings → Database → connection string).
import postgres from 'postgres';
import type { Dataset, DiseaseProfile, RunResult } from '../types.ts';

export async function publishToPostgres(url: string, profile: DiseaseProfile, ds: Dataset, run?: RunResult, digest?: string) {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx: any) => {
      await tx`insert into diseases (id, name, short_name, genes, aliases, omim_id, orphanet_id, profile)
        values (${profile.id}, ${profile.name}, ${profile.shortName}, ${profile.genes}, ${profile.aliases},
                ${profile.omimId ?? null}, ${profile.orphanetId ?? null}, ${tx.json(profile)})
        on conflict (id) do update set name = excluded.name, short_name = excluded.short_name, genes = excluded.genes,
          aliases = excluded.aliases, profile = excluded.profile, updated_at = now()`;

      for (const o of Object.values(ds.organizations)) {
        await tx`insert into organizations (id, name, kind, country, city, ror_id, openalex_id)
          values (${o.id}, ${o.name}, ${o.kind}, ${o.country ?? null}, ${o.city ?? null}, ${o.rorId ?? null}, ${o.openalexId ?? null})
          on conflict (id) do update set name = excluded.name, kind = excluded.kind, country = excluded.country,
            city = excluded.city, ror_id = excluded.ror_id, openalex_id = excluded.openalex_id, updated_at = now()`;
      }
      for (const p of Object.values(ds.people)) {
        await tx`insert into people (id, full_name, orcid, openalex_id, nih_profile_id, primary_org_id, roles)
          values (${p.id}, ${p.fullName}, ${p.orcid ?? null}, ${p.openalexId ?? null}, ${p.nihProfileId ?? null}, ${p.orgIds[0] ?? null}, ${p.roles})
          on conflict (id) do update set full_name = excluded.full_name, orcid = excluded.orcid, openalex_id = excluded.openalex_id,
            nih_profile_id = excluded.nih_profile_id, primary_org_id = excluded.primary_org_id, roles = excluded.roles, updated_at = now()`;
        for (const orgId of p.orgIds) {
          await tx`insert into person_affiliations (person_id, org_id, source) values (${p.id}, ${orgId}, 'engine') on conflict do nothing`;
        }
      }
      for (const w of Object.values(ds.works)) {
        await tx`insert into works (id, kind, title, abstract, doi, pmid, pmcid, openalex_id, journal, published_on, url, open_access, sources, first_seen_at)
          values (${w.id}, ${w.kind}, ${w.title}, ${w.abstract ?? null}, ${w.doi ?? null}, ${w.pmid ?? null}, ${w.pmcid ?? null},
                  ${w.openalexId ?? null}, ${w.journal ?? null}, ${w.publishedOn ?? null}, ${w.url ?? null}, ${w.openAccess ?? null}, ${w.sources}, ${w.firstSeenAt})
          on conflict (id) do update set kind = excluded.kind, title = excluded.title, abstract = excluded.abstract, doi = excluded.doi,
            pmid = excluded.pmid, pmcid = excluded.pmcid, openalex_id = excluded.openalex_id, journal = excluded.journal,
            published_on = excluded.published_on, url = excluded.url, open_access = excluded.open_access, sources = excluded.sources, updated_at = now()`;
        await tx`delete from work_authors where work_id = ${w.id}`;
        for (const a of w.authors) {
          await tx`insert into work_authors (work_id, person_id, position, org_ids) values (${w.id}, ${a.personId}, ${a.position}, ${a.orgIds}) on conflict do nothing`;
        }
        await tag(tx, profile.id, 'work', w);
      }
      for (const t of Object.values(ds.trials)) {
        await tx`insert into trials (id, nct_id, title, summary, status, phases, sponsor_org_id, conditions, interventions, locations, start_date, completion_date, last_update, url, first_seen_at)
          values (${t.id}, ${t.nctId}, ${t.title}, ${t.summary ?? null}, ${t.status ?? null}, ${t.phases}, ${t.sponsorOrgId ?? null}, ${t.conditions},
                  ${tx.json(t.interventions)}, ${tx.json(t.locations)}, ${t.startDate ?? null}, ${t.completionDate ?? null}, ${t.lastUpdate ?? null}, ${t.url}, ${t.firstSeenAt})
          on conflict (id) do update set title = excluded.title, summary = excluded.summary, status = excluded.status, phases = excluded.phases,
            sponsor_org_id = excluded.sponsor_org_id, conditions = excluded.conditions, interventions = excluded.interventions,
            locations = excluded.locations, start_date = excluded.start_date, completion_date = excluded.completion_date,
            last_update = excluded.last_update, updated_at = now()`;
        await tx`delete from trial_people where trial_id = ${t.id}`;
        for (const p of t.people) await tx`insert into trial_people values (${t.id}, ${p.personId}, ${p.role ?? null}) on conflict do nothing`;
        await tag(tx, profile.id, 'trial', t);
      }
      for (const g of Object.values(ds.grants)) {
        await tx`insert into grants (id, project_num, title, abstract, agency, org_id, fiscal_year, amount, start_date, end_date, url, first_seen_at)
          values (${g.id}, ${g.projectNum}, ${g.title}, ${g.abstract ?? null}, ${g.agency ?? null}, ${g.orgId ?? null}, ${g.fiscalYear ?? null},
                  ${g.amount ?? null}, ${g.startDate ?? null}, ${g.endDate ?? null}, ${g.url ?? null}, ${g.firstSeenAt})
          on conflict (id) do update set title = excluded.title, abstract = excluded.abstract, agency = excluded.agency, org_id = excluded.org_id,
            fiscal_year = excluded.fiscal_year, amount = excluded.amount, start_date = excluded.start_date, end_date = excluded.end_date, updated_at = now()`;
        await tx`delete from grant_people where grant_id = ${g.id}`;
        for (const p of g.people) await tx`insert into grant_people values (${g.id}, ${p.personId}, ${p.role ?? null}) on conflict do nothing`;
        await tag(tx, profile.id, 'grant', g);
      }
      if (run) {
        await tx`insert into engine_runs (disease_id, started_at, finished_at, stats, digest)
          values (${profile.id}, ${run.startedAt}, ${run.finishedAt}, ${tx.json(run.stats)}, ${digest ?? null})`;
      }
    });
  } finally {
    await sql.end();
  }
}

async function tag(tx: any, disease: string, kind: string, r: { id: string; relevance: string; approaches: string[]; tags: string[]; firstSeenAt: string }) {
  await tx`insert into disease_items (disease_id, item_kind, item_id, relevance, approaches, tags, first_seen_at)
    values (${disease}, ${kind}, ${r.id}, ${r.relevance}, ${r.approaches}, ${r.tags}, ${r.firstSeenAt})
    on conflict (disease_id, item_kind, item_id) do update set relevance = excluded.relevance, approaches = excluded.approaches, tags = excluded.tags`;
}
