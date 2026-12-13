-- ODV app – aggiornamento 002: schede assegnate alle atlete
-- Da incollare in Supabase → SQL Editor → New query → Run (una volta sola).

-- a chi è assegnata ogni scheda
create table if not exists public.block_assignments (
  block_id uuid not null references public.blocks(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  primary key (block_id, athlete_id)
);
alter table public.block_assignments enable row level security;
drop policy if exists block_assignments_read on public.block_assignments;
create policy block_assignments_read on public.block_assignments for select using (athlete_id = auth.uid() or public.is_admin());
drop policy if exists block_assignments_write on public.block_assignments;
create policy block_assignments_write on public.block_assignments for all using (public.is_admin()) with check (public.is_admin());

-- registrazione: spunta "modificato" + motivo
alter table public.exercise_logs add column if not exists modified boolean not null default false;
alter table public.exercise_logs add column if not exists reason text;

-- le atlete vedono solo le schede assegnate a loro
create or replace function public.can_see_block(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.block_assignments where block_id = b and athlete_id = auth.uid());
$$;

drop policy if exists blocks_read on public.blocks;
create policy blocks_read on public.blocks for select using (public.can_see_block(id));

drop policy if exists block_sessions_read on public.block_sessions;
create policy block_sessions_read on public.block_sessions for select using (public.can_see_block(block_id));

drop policy if exists block_exercises_read on public.block_exercises;
create policy block_exercises_read on public.block_exercises for select using (
  exists (select 1 from public.block_sessions s where s.id = block_session_id and public.can_see_block(s.block_id))
);

-- permessi API
grant select, insert, update, delete on public.block_assignments to authenticated;
grant all on public.block_assignments to service_role;
grant execute on function public.can_see_block(uuid) to authenticated;
