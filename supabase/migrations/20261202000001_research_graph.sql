-- RareHub · research graph
-- Everything the engine collects: diseases, works, trials, grants, people,
-- organizations, research programs, and the links between them.
-- Public-readable; only the engine (service role) writes.

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ── Diseases ────────────────────────────────────────────────────────────
create table diseases (
  id            text primary key,              -- slug, e.g. 'bpan'
  name          text not null,                 -- 'Beta-propeller protein-associated neurodegeneration'
  short_name    text not null,                 -- 'BPAN'
  genes         text[] not null default '{}',  -- {'WDR45'}
  aliases       text[] not null default '{}',
  omim_id       text,
  orphanet_id   text,
  profile       jsonb not null default '{}',   -- full disease profile (search terms etc.)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ── Organizations (universities, hospitals, companies, foundations, agencies)
create type org_kind as enum ('university','hospital','company','foundation','government','nonprofit','other');

create table organizations (
  id            uuid primary key,
  name          text not null,
  kind          org_kind not null default 'other',
  country       text,
  city          text,
  ror_id        text unique,                   -- https://ror.org identifier
  openalex_id   text unique,
  website       text,
  claimed_by    uuid,                          -- organization account once claimed
  verified_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ── People (researchers, clinicians, investigators)
create table people (
  id              uuid primary key,
  full_name       text not null,
  orcid           text unique,
  openalex_id     text unique,
  nih_profile_id  text unique,
  primary_org_id  uuid references organizations(id) on delete set null,
  roles           text[] not null default '{}', -- researcher, clinician, investigator
  claimed_by      uuid,                         -- user who claimed this profile
  verified_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table person_affiliations (
  person_id   uuid not null references people(id) on delete cascade,
  org_id      uuid not null references organizations(id) on delete cascade,
  last_seen   date,
  source      text not null,
  primary key (person_id, org_id)
);

-- ── Works (papers, preprints, reviews)
create type work_kind as enum ('article','preprint','review','case_report','abstract','other');

create table works (
  id            uuid primary key,
  kind          work_kind not null default 'article',
  title         text not null,
  abstract      text,
  doi           text unique,
  pmid          text unique,
  pmcid         text unique,
  openalex_id   text unique,
  journal       text,
  published_on  date,
  url           text,
  open_access   boolean,
  sources       text[] not null default '{}',   -- which collectors found it
  embedding     vector(1024),                   -- filled by processing step (later)
  first_seen_at timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table work_authors (
  work_id    uuid not null references works(id) on delete cascade,
  person_id  uuid not null references people(id) on delete cascade,
  position   int not null,
  org_ids    uuid[] not null default '{}',
  primary key (work_id, person_id)
);

-- ── Clinical trials
create table trials (
  id               uuid primary key,
  nct_id           text unique not null,
  title            text not null,
  summary          text,
  status           text,                        -- RECRUITING, COMPLETED, ...
  phases           text[] not null default '{}',
  sponsor_org_id   uuid references organizations(id) on delete set null,
  conditions       text[] not null default '{}',
  interventions    jsonb not null default '[]',
  locations        jsonb not null default '[]',
  start_date       date,
  completion_date  date,
  last_update      date,
  url              text,
  first_seen_at    timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table trial_people (
  trial_id   uuid not null references trials(id) on delete cascade,
  person_id  uuid not null references people(id) on delete cascade,
  role       text,
  primary key (trial_id, person_id)
);

-- ── Grants (NIH RePORTER first; other funders later)
create table grants (
  id            uuid primary key,
  project_num   text unique not null,
  title         text not null,
  abstract      text,
  agency        text,
  org_id        uuid references organizations(id) on delete set null,
  fiscal_year   int,
  amount        numeric,
  start_date    date,
  end_date      date,
  url           text,
  first_seen_at timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table grant_people (
  grant_id   uuid not null references grants(id) on delete cascade,
  person_id  uuid not null references people(id) on delete cascade,
  role       text,                              -- 'pi', 'contact_pi'
  primary key (grant_id, person_id)
);

-- ── Which items belong to which disease, with engine tags
create type item_kind as enum ('work','trial','grant','program');

create table disease_items (
  disease_id   text not null references diseases(id) on delete cascade,
  item_kind    item_kind not null,
  item_id      uuid not null,
  relevance    text not null default 'core',    -- core | mention | review
  approaches   text[] not null default '{}',    -- gene_replacement, aso, small_molecule, ...
  tags         text[] not null default '{}',
  first_seen_at timestamptz not null default now(),
  primary key (disease_id, item_kind, item_id)
);
create index disease_items_by_kind on disease_items (disease_id, item_kind, first_seen_at desc);

-- ── Research programs: "who is working on what" (curated + engine-proposed)
create type modality as enum (
  'gene_replacement','gene_editing','aso','small_molecule','cell_therapy',
  'natural_history','biomarker','diagnostic','model_system','other');
create type program_stage as enum (
  'discovery','preclinical','ind_enabling','phase_1','phase_2','phase_3','approved','paused','unknown');

create table programs (
  id            uuid primary key default gen_random_uuid(),
  disease_id    text not null references diseases(id) on delete cascade,
  name          text not null,
  modality      modality not null default 'other',
  stage         program_stage not null default 'unknown',
  summary       text,
  lead_org_id   uuid references organizations(id) on delete set null,
  lead_person_id uuid references people(id) on delete set null,
  status        text not null default 'proposed', -- proposed (engine) | confirmed (human) | claimed (owner)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table program_evidence (
  program_id  uuid not null references programs(id) on delete cascade,
  item_kind   item_kind not null,
  item_id     uuid not null,
  primary key (program_id, item_kind, item_id)
);

-- ── Engine bookkeeping
create table engine_runs (
  id           uuid primary key default gen_random_uuid(),
  disease_id   text not null references diseases(id) on delete cascade,
  started_at   timestamptz not null,
  finished_at  timestamptz,
  since        date,
  stats        jsonb not null default '{}',     -- per source: found / new / updated / error
  digest       text                             -- markdown summary of what's new
);

create table raw_records (
  source      text not null,                    -- europepmc, openalex, clinicaltrials, nihreporter
  source_id   text not null,
  disease_id  text not null references diseases(id) on delete cascade,
  payload     jsonb not null,
  fetched_at  timestamptz not null default now(),
  primary key (source, source_id, disease_id)
);

-- ── Read access: the research graph is public
do $$
declare t text;
begin
  foreach t in array array['diseases','organizations','people','person_affiliations','works','work_authors',
    'trials','trial_people','grants','grant_people','disease_items','programs','program_evidence','engine_runs']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (true)', t || '_public_read', t);
  end loop;
  alter table raw_records enable row level security;  -- engine only, no public policy
end $$;
