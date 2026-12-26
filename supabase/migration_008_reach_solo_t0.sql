-- ODV app – aggiornamento 008: il reach vale solo al primo test
-- Cancella i valori di reach (1 e 2 mani) di tutte le sessioni tranne la prima di ogni atleta.
-- Le elevazioni sono già calcolate sul reach del primo test. Da eseguire una volta.

delete from public.test_results r
using public.test_sessions s
where r.test_session_id = s.id
  and r.test_code in ('reach1_cm', 'reach2_cm')
  and s.date > (
    select min(s2.date) from public.test_results r2 join public.test_sessions s2 on s2.id = r2.test_session_id
    where r2.athlete_id = r.athlete_id and r2.test_code = r.test_code
  );
