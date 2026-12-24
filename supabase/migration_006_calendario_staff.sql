-- ODV app – aggiornamento 006: calendario, staff tecnico, formazioni, foto atlete
-- Da incollare in Supabase → SQL Editor → New query → Run. Si può rieseguire.

-- ========== STAFF TECNICO (sola lettura) ==========
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','athlete','staff'));
alter table public.profiles add column if not exists photo_path text;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff' and active);
$$;
-- admin o staff: può vedere i dati di tutte
create or replace function public.can_view_all()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_staff();
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.can_view_all());

do $$
declare t text;
begin
  foreach t in array array['session_logs','wellness','test_results','exercise_logs','block_assignments'] loop
    execute format('drop policy if exists %1$s_staff_read on public.%1$s', t);
    execute format('create policy %1$s_staff_read on public.%1$s for select using (public.is_staff())', t);
  end loop;
end $$;

create or replace function public.can_see_block(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_view_all() or exists (select 1 from public.block_assignments where block_id = b and athlete_id = auth.uid());
$$;

-- ========== CALENDARIO ==========
alter table public.matches add column if not exists time time;
alter table public.matches add column if not exists venue text;

-- allenamenti fissi della settimana (1 = lunedì … 7 = domenica)
create table if not exists public.training_slots (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 1 and 7),
  time time not null,
  venue text not null default '',
  active boolean not null default true
);
-- variazioni di un singolo giorno (orario/palestra diversi, annullato, allenamento extra)
create table if not exists public.training_overrides (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  slot_id uuid references public.training_slots(id) on delete cascade,
  cancelled boolean not null default false,
  time time,
  venue text,
  note text,
  unique (date, slot_id)
);

-- ========== FORMAZIONI (solo admin e staff) ==========
create table if not exists public.match_lineups (
  match_id uuid not null references public.matches(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('titolare','entrata','panchina')),
  primary key (match_id, athlete_id)
);

alter table public.training_slots enable row level security;
alter table public.training_overrides enable row level security;
alter table public.match_lineups enable row level security;

do $$
declare t text;
begin
  foreach t in array array['training_slots','training_overrides'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (auth.uid() is not null)', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_write on public.%1$s for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
drop policy if exists match_lineups_all on public.match_lineups;
create policy match_lineups_all on public.match_lineups for all using (public.can_view_all()) with check (public.can_view_all());

-- allenamenti di partenza (solo se la tabella è vuota)
insert into public.training_slots (weekday, time, venue)
select * from (values (1, time '20:00', 'Villatora'), (2, time '20:30', 'Roncaglia'), (4, time '20:30', 'Villatora')) v
where not exists (select 1 from public.training_slots);

-- ========== FOTO ATLETE (archivio privato) ==========
insert into storage.buckets (id, name, public) values ('foto', 'foto', false) on conflict (id) do nothing;
drop policy if exists foto_read on storage.objects;
create policy foto_read on storage.objects for select to authenticated
  using (bucket_id = 'foto' and (public.can_view_all() or name like auth.uid()::text || '%'));
drop policy if exists foto_write on storage.objects;
create policy foto_write on storage.objects for all to authenticated
  using (bucket_id = 'foto' and public.is_admin()) with check (bucket_id = 'foto' and public.is_admin());

-- ========== permessi API ==========
grant select, insert, update, delete on public.training_slots, public.training_overrides, public.match_lineups to authenticated;
grant all on public.training_slots, public.training_overrides, public.match_lineups to service_role;
grant execute on function public.is_staff(), public.can_view_all() to authenticated;
