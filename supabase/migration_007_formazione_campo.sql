-- ODV app – aggiornamento 007: formazione sul campo (posizioni 1-6 + libero)
-- Da incollare in Supabase → SQL Editor → New query → Run. Si può rieseguire.

-- posizione in campo: 1..6 come in rotazione (1 = battuta), 7 = libero
alter table public.match_lineups add column if not exists slot smallint check (slot between 1 and 7);
create unique index if not exists match_lineups_slot on public.match_lineups (match_id, slot) where slot is not null;

-- la panchina non si salva più: chi non è titolare né entrata è in panchina
delete from public.match_lineups where status = 'panchina';

-- permessi staff (ripetuti per sicurezza)
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff' and active);
$$;
create or replace function public.can_view_all()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_staff();
$$;
drop policy if exists match_lineups_all on public.match_lineups;
create policy match_lineups_all on public.match_lineups for all using (public.can_view_all()) with check (public.can_view_all());
grant select, insert, update, delete on public.match_lineups to authenticated;
grant execute on function public.is_staff(), public.can_view_all() to authenticated;

-- controllo: elenca gli account staff (devono avere role = staff e active = true)
select username, full_name, role, active from public.profiles where role <> 'athlete';
