-- ODV app – aggiornamento 011: registro infortuni (compila solo l'admin; lo staff legge; le atlete no)
-- Da incollare in Supabase → SQL Editor → New query → Run. Si può rieseguire.
create table if not exists public.injuries (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  date_start date not null,
  date_end date,                       -- vuota = ancora ferma / in corso
  area text not null,
  side text check (side in ('dx','sn','')),
  kind text check (kind in ('acuto','sovraccarico')),
  context text check (context in ('allenamento','partita','fuori')),
  notes text,
  created_at timestamptz not null default now()
);
alter table public.injuries enable row level security;
drop policy if exists injuries_read on public.injuries;
create policy injuries_read on public.injuries for select using (public.can_view_all());
drop policy if exists injuries_write on public.injuries;
create policy injuries_write on public.injuries for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.injuries to authenticated;
grant all on public.injuries to service_role;
