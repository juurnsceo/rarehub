-- RareHub · patient logs (prototype)
-- No names, no addresses, no exact birth dates. A patient is an anonymous ID
-- owned by a parent account, plus coarse facts (birth year, region).
-- Photos and video live in a private storage bucket, never in these tables.
-- Research access will only ever go through consented, de-identified exports.

create table patients (
  id           uuid primary key default gen_random_uuid(),
  disease_id   text not null references diseases(id),
  birth_year   int check (birth_year between 1900 and 2100),
  sex          text check (sex in ('female','male','other','unknown')),
  region       text,                           -- country or state only, e.g. 'US-NY'
  variant      text,                           -- optional, e.g. WDR45 c.###, entered by parent
  created_by   uuid not null references profiles(id) on delete cascade,
  created_at   timestamptz not null default now()
);

create table caregivers (
  patient_id  uuid not null references patients(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  role        text not null default 'parent',  -- parent | caregiver | clinician
  primary key (patient_id, user_id)
);

create table medications (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references patients(id) on delete cascade,
  name         text not null,
  dose         numeric,
  unit         text,
  schedule     text,                            -- '2x daily', free text for prototype
  started_on   date,
  stopped_on   date,
  created_at   timestamptz not null default now()
);

create type event_kind as enum ('seizure','dose','missed_dose','symptom','sleep','hospital','milestone','note');

create table events (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references patients(id) on delete cascade,
  kind         event_kind not null,
  occurred_at  timestamptz not null,
  ended_at     timestamptz,
  medication_id uuid references medications(id) on delete set null,
  data         jsonb not null default '{}',    -- seizure type, triggers, rescue med, notes ...
  created_by   uuid not null references profiles(id),
  created_at   timestamptz not null default now()
);
create index events_by_patient on events (patient_id, occurred_at desc);

create table event_media (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references events(id) on delete cascade,
  storage_path  text not null,                 -- private bucket 'patient-media'
  kind          text not null check (kind in ('photo','video','audio')),
  created_at    timestamptz not null default now()
);

create table consents (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references patients(id) on delete cascade,
  scope        text not null,                  -- e.g. 'research_deidentified'
  version      text not null,
  granted_by   uuid not null references profiles(id),
  granted_at   timestamptz not null default now(),
  revoked_at   timestamptz
);

-- Access: only the patient's caregivers.
create or replace function is_caregiver(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from caregivers c where c.patient_id = p and c.user_id = auth.uid())
$$;

-- The creator becomes the first caregiver automatically.
create or replace function add_creator_as_caregiver() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into caregivers (patient_id, user_id, role) values (new.id, new.created_by, 'parent');
  return new;
end $$;
create trigger patients_creator after insert on patients for each row execute function add_creator_as_caregiver();

alter table patients    enable row level security;
alter table caregivers  enable row level security;
alter table medications enable row level security;
alter table events      enable row level security;
alter table event_media enable row level security;
alter table consents    enable row level security;

create policy patients_insert on patients for insert with check (created_by = auth.uid());
create policy patients_rw     on patients for select using (is_caregiver(id));
create policy patients_upd    on patients for update using (is_caregiver(id));

create policy caregivers_read on caregivers for select using (is_caregiver(patient_id));

create policy medications_rw on medications for all using (is_caregiver(patient_id)) with check (is_caregiver(patient_id));
create policy events_rw      on events      for all using (is_caregiver(patient_id)) with check (is_caregiver(patient_id) and created_by = auth.uid());
create policy consents_rw    on consents    for all using (is_caregiver(patient_id)) with check (is_caregiver(patient_id));
create policy media_rw       on event_media for all
  using (exists (select 1 from events e where e.id = event_id and is_caregiver(e.patient_id)))
  with check (exists (select 1 from events e where e.id = event_id and is_caregiver(e.patient_id)));
