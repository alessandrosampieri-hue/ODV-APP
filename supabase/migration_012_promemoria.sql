-- ODV app – aggiornamento 012: promemoria del lunedì (notifiche web push)
-- PRIMA: Supabase → Database → Extensions → attiva "pg_cron" e "pg_net".
-- POI: deploy della funzione "notify" (vedi supabase/functions/notify/index.ts).
-- INFINE: incolla questo file nel SQL Editor → Run. Si può rieseguire.

-- iscrizioni alle notifiche (una per telefono)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text unique not null,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- segreti dell'app: leggibili solo dal server (nessun permesso alle utenti)
create table if not exists public.app_secrets (key text primary key, value jsonb not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
grant all on public.app_secrets to service_role;
insert into public.app_secrets (key, value)
values ('cron_token', jsonb_build_object('token', encode(extensions.gen_random_bytes(24), 'hex')))
on conflict (key) do nothing;

-- invio automatico: lunedì 9:00 e 13:00 ora italiana (il cron usa l'ora UTC: in estate arriva un'ora dopo)
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin perform cron.unschedule('odv-wellness-1'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('odv-wellness-2'); exception when others then null; end $$;
select cron.schedule('odv-wellness-1', '0 8 * * 1', $job$
  select net.http_post(
    url := 'https://yxnwkaitksiyjbzstrfs.supabase.co/functions/v1/notify',
    headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_L5Uv68fmitYt8EZvM9Uoew_kp3hOiec"}'::jsonb,
    body := jsonb_build_object('action', 'monday', 'round', 1, 'token', (select value->>'token' from public.app_secrets where key = 'cron_token')));
$job$);
select cron.schedule('odv-wellness-2', '0 12 * * 1', $job$
  select net.http_post(
    url := 'https://yxnwkaitksiyjbzstrfs.supabase.co/functions/v1/notify',
    headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_L5Uv68fmitYt8EZvM9Uoew_kp3hOiec"}'::jsonb,
    body := jsonb_build_object('action', 'monday', 'round', 2, 'token', (select value->>'token' from public.app_secrets where key = 'cron_token')));
$job$);

select jobname, schedule from cron.job where jobname like 'odv-%';
