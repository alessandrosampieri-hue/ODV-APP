-- ODV app – aggiornamento 013: RPE Borg 6-20 (facoltativo) per la seduta con la palla
-- Il carico (UA) resta calcolato con la CR-10: questo campo è solo un dato in più.
alter table public.session_logs add column if not exists rpe_borg smallint check (rpe_borg between 6 and 20);
