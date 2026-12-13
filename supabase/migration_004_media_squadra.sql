-- ODV app – aggiornamento 004: media di squadra del carico settimanale
-- Ogni atleta vede solo la MEDIA (mai i dati delle compagne).
-- Da incollare in Supabase → SQL Editor → New query → Run (una volta sola).

create or replace function public.team_weekly_load(p_from date, p_to date)
returns table(week date, avg_total numeric, avg_weights numeric, n int)
language sql stable security definer set search_path = public as $$
  with per as (
    select date_trunc('week', l.date)::date as week, l.athlete_id,
      sum(case when l.absent then 0 else coalesce(l.rpe_total, 0) * coalesce(l.duration_total, 0) end) as tot,
      sum(case when l.absent then 0 else coalesce(l.rpe_weights, 0) * coalesce(l.duration_weights, 0) end) as w
    from public.session_logs l
    join public.profiles p on p.id = l.athlete_id and p.role = 'athlete' and p.active
    where l.date between p_from and p_to and auth.uid() is not null
    group by 1, 2
  )
  select week, round(avg(tot)), round(avg(w)), count(*)::int from per group by week order by week;
$$;

grant execute on function public.team_weekly_load(date, date) to authenticated;
