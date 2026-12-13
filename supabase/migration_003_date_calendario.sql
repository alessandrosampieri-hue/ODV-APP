-- ODV app – aggiornamento 003: le sedute di una scheda hanno date scelte dal calendario
-- (invece di "giorno della settimana × numero di settimane").
-- Da incollare in Supabase → SQL Editor → New query → Run (una volta sola).

alter table public.block_sessions add column if not exists dates date[] not null default '{}';

-- converte le schede già create: una data per ogni settimana nel giorno scelto
update public.block_sessions s
set dates = (
  select array_agg((b.start_date + ((w - 1) * 7 + s.weekday - 1))::date order by w)
  from public.blocks b, generate_series(1, b.weeks) w
  where b.id = s.block_id
)
where cardinality(s.dates) = 0;

-- "settimane" non è più un limite: diventa solo informativo
alter table public.blocks drop constraint if exists blocks_weeks_check;
alter table public.blocks alter column weeks set default 1;
alter table public.block_sessions alter column weekday set default 1;

-- le prescrizioni (serie/rip/carico) sono legate alla data, non al numero di settimana
update public.block_exercises e
set prescriptions = coalesce((
  select jsonb_agg(p || jsonb_build_object('date', s.dates[(p->>'week')::int]))
  from jsonb_array_elements(e.prescriptions) p
  where p ? 'week'
), '[]'::jsonb)
from public.block_sessions s
where s.id = e.block_session_id and not exists (select 1 from jsonb_array_elements(e.prescriptions) p where p ? 'date');

-- anche le registrazioni delle atlete sono legate alla data della seduta
alter table public.exercise_logs add column if not exists session_date date;
alter table public.exercise_logs alter column week drop not null;
update public.exercise_logs l
set session_date = s.dates[l.week]
from public.block_exercises e join public.block_sessions s on s.id = e.block_session_id
where e.id = l.block_exercise_id and l.session_date is null;
delete from public.exercise_logs where session_date is null;
alter table public.exercise_logs drop constraint if exists exercise_logs_athlete_id_block_exercise_id_week_key;
create unique index if not exists exercise_logs_unique_date on public.exercise_logs (athlete_id, block_exercise_id, session_date);
