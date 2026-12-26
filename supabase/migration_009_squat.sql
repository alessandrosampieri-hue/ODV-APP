-- ODV app – aggiornamento 009: medie di squadra anche per 1RM squat stimato (Brzycki + RPE)
-- Sostituisce la funzione dell'aggiornamento 005.
-- Ogni atleta vede solo le MEDIE (mai i valori delle compagne).
-- Regole: solo atlete attive; nei salti e nelle elevazioni esclusi i liberi;
-- elevazione = salto − reach del PRIMO test in cui il reach è stato misurato.
-- Da incollare in Supabase → SQL Editor → New query → Run. Si può rieseguire.

create or replace function public.team_test_summary()
returns table(test_session_id uuid, test_code text, side text, avg_value numeric, n int)
language sql stable security definer set search_path = public as $$
  with best as (
    select r.test_session_id, r.athlete_id, r.test_code, r.side, ts.date,
      case when r.test_code in ('ttest_s','backscratch_cm') then min(r.value) else max(r.value) end as v
    from public.test_results r
    join public.test_sessions ts on ts.id = r.test_session_id
    join public.profiles p on p.id = r.athlete_id and p.role = 'athlete' and p.active
    where auth.uid() is not null
    group by 1, 2, 3, 4, 5
  ),
  base_reach as (
    select distinct on (athlete_id, test_code) athlete_id, test_code, v
    from best where test_code in ('reach1_cm','reach2_cm')
    order by athlete_id, test_code, date
  ),
  derived as (
    select s.test_session_id, s.athlete_id, 'elev_spike_cm'::text as test_code, ''::text as side, s.v - b.v as v
    from best s join base_reach b on b.athlete_id = s.athlete_id and b.test_code = 'reach1_cm'
    where s.test_code = 'spike_jump_cm'
    union all
    select s.test_session_id, s.athlete_id, 'elev_block_cm', '', s.v - b.v
    from best s join base_reach b on b.athlete_id = s.athlete_id and b.test_code = 'reach2_cm'
    where s.test_code = 'block_jump_cm'
    union all
    select h.test_session_id, h.athlete_id, 'bmi', '', w.v / ((h.v / 100.0) ^ 2)
    from best h join best w on w.test_session_id = h.test_session_id and w.athlete_id = h.athlete_id and w.test_code = 'weight_kg'
    where h.test_code = 'height_cm' and h.v > 0
  ),
  squat as (
    select l.test_session_id, l.athlete_id,
      l.v * 36.0 / (37 - (r.v + case when e.v between 5 and 10 then 10 - e.v else 0 end)) as rm
    from best l
    join best r on r.test_session_id = l.test_session_id and r.athlete_id = l.athlete_id and r.test_code = 'squat_reps'
    left join best e on e.test_session_id = l.test_session_id and e.athlete_id = l.athlete_id and e.test_code = 'squat_rpe'
    where l.test_code = 'squat_load_kg' and r.v >= 1
      and (r.v + case when e.v between 5 and 10 then 10 - e.v else 0 end) < 37
  ),
  squat_d as (
    select test_session_id, athlete_id, 'squat_1rm_kg'::text as test_code, ''::text as side, rm as v from squat
    union all
    select q.test_session_id, q.athlete_id, 'squat_rel', '', q.rm / w.v
    from squat q join best w on w.test_session_id = q.test_session_id and w.athlete_id = q.athlete_id and w.test_code = 'weight_kg'
    where w.v > 0
  ),
  allv as (
    select test_session_id, athlete_id, test_code, side, v from best
    union all select * from derived
    union all select * from squat_d
  )
  select a.test_session_id, a.test_code, a.side, round(avg(a.v), 2), count(*)::int
  from allv a join public.profiles p on p.id = a.athlete_id
  where not (a.test_code in ('spike_jump_cm','block_jump_cm','elev_spike_cm','elev_block_cm') and coalesce(p.position,'') = 'libero')
  group by 1, 2, 3;
$$;

grant execute on function public.team_test_summary() to authenticated;
