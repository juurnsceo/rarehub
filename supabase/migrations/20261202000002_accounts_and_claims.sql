-- RareHub · accounts, roles, profile claims, follows
-- Every signed-in user has one profile with one role. Researchers and
-- organizations claim the records the engine already built for them.

create type user_role as enum ('parent','researcher','clinician','organization','admin');

create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null,
  role          user_role not null default 'parent',
  person_id     uuid references people(id) on delete set null,       -- set when a claim is approved
  org_id        uuid references organizations(id) on delete set null,
  orcid         text,                                                -- researcher verification
  npi           text,                                                -- US clinician verification (NPI registry)
  verified_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create type claim_method as enum ('orcid','institution_email','npi','manual');
create type claim_status as enum ('pending','approved','rejected');

create table claims (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  entity_kind  text not null check (entity_kind in ('person','organization')),
  entity_id    uuid not null,
  method       claim_method not null,
  evidence     jsonb not null default '{}',
  status       claim_status not null default 'pending',
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  unique (user_id, entity_kind, entity_id)
);

create table follows (
  user_id      uuid not null references profiles(id) on delete cascade,
  entity_kind  text not null check (entity_kind in ('disease','person','organization','program','trial')),
  entity_key   text not null,          -- disease slug or uuid as text
  created_at   timestamptz not null default now(),
  primary key (user_id, entity_kind, entity_key)
);

alter table profiles enable row level security;
alter table claims   enable row level security;
alter table follows  enable row level security;

create policy profiles_self_read   on profiles for select using (id = auth.uid());
create policy profiles_self_insert on profiles for insert with check (id = auth.uid() and verified_at is null);
create policy profiles_self_update on profiles for update using (id = auth.uid());

create policy claims_self_read   on claims for select using (user_id = auth.uid());
create policy claims_self_insert on claims for insert with check (user_id = auth.uid() and status = 'pending');

create policy follows_self_all on follows for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Users can't set their own verification or approve their own claim:
-- verified_at / claim status are only changed by the service role (admin review).
create or replace function protect_verification() returns trigger language plpgsql as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role'
     and (new.verified_at is distinct from old.verified_at
          or new.person_id is distinct from old.person_id
          or new.org_id is distinct from old.org_id) then
    raise exception 'verification fields are set by review only';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on profiles for each row execute function protect_verification();
