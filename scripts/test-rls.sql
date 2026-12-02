-- RLS checks: a parent sees only their own patient; nobody else does.
grant usage on schema public, auth to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public, auth to authenticated;

insert into diseases (id, name, short_name, genes) values ('bpan','Beta-propeller protein-associated neurodegeneration','BPAN','{WDR45}');
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into profiles (id, display_name) values
  ('00000000-0000-0000-0000-00000000000a','Parent A'), ('00000000-0000-0000-0000-00000000000b','Parent B');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a', false);
insert into patients (disease_id, birth_year, sex, region, created_by)
  values ('bpan', 2019, 'female', 'US-NY', '00000000-0000-0000-0000-00000000000a');

do $$ declare p uuid; begin
  select id into p from patients;
  if p is null then raise exception 'parent A cannot see own patient'; end if;
  insert into events (patient_id, kind, occurred_at, data, created_by)
    values (p, 'seizure', now(), '{"type":"absence","duration_s":20}', auth.uid());
end $$;

-- Parent B sees nothing
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from patients) <> 0 then raise exception 'parent B can see patient A'; end if;
  if (select count(*) from events) <> 0 then raise exception 'parent B can see events of A'; end if;
end $$;

-- Users cannot verify themselves
do $$ begin
  begin
    update profiles set verified_at = now() where id = auth.uid();
    raise exception 'self-verification was allowed';
  exception when raise_exception then
    if sqlerrm = 'self-verification was allowed' then raise; end if;
  end;
end $$;

-- Research graph is publicly readable
do $$ begin
  if (select count(*) from diseases) <> 1 then raise exception 'diseases not readable'; end if;
end $$;
reset role;
