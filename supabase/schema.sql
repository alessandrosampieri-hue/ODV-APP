-- ODV app – schema del database
-- Da incollare UNA VOLTA in Supabase → SQL Editor → New query → Run.

-- =========================================================
-- PROFILI
-- =========================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null default '',
  role text not null default 'athlete' check (role in ('admin','athlete')),
  position text check (position in ('schiacciatrice','opposto','centrale','palleggiatrice','libero')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Crea il profilo quando nasce un utente (username e nome arrivano dai metadata)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, full_name, role, position)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when new.raw_app_meta_data->>'role' = 'admin' then 'admin' else 'athlete' end,
    nullif(new.raw_user_meta_data->>'position', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- =========================================================
-- SEDUTE (RPE)
-- =========================================================
create table if not exists public.session_logs (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  rpe_weights smallint check (rpe_weights between 0 and 10),
  duration_weights smallint check (duration_weights between 0 and 300),
  rpe_total smallint check (rpe_total between 0 and 10),
  duration_total smallint check (duration_total between 0 and 400),
  absent boolean not null default false,
  notes text,
  entered_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (athlete_id, date)
);

-- =========================================================
-- WELLNESS (lunedì) – 1..5, 5 = condizione migliore
-- =========================================================
create table if not exists public.wellness (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  fatigue smallint not null check (fatigue between 1 and 5),
  sleep smallint not null check (sleep between 1 and 5),
  soreness smallint not null check (soreness between 1 and 5),
  stress smallint not null check (stress between 1 and 5),
  mood smallint not null check (mood between 1 and 5),
  entered_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (athlete_id, date)
);

-- =========================================================
-- PARTITE (solo calendario, non entrano nel carico)
-- =========================================================
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  opponent text not null,
  home boolean not null default true,
  notes text
);

-- =========================================================
-- TEST (inizio / metà / fine stagione)
-- =========================================================
create table if not exists public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phase text not null check (phase in ('inizio','meta','fine','altro')),
  date date not null
);

create table if not exists public.test_results (
  id uuid primary key default gen_random_uuid(),
  test_session_id uuid not null references public.test_sessions(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  test_code text not null,
  side text not null default '' check (side in ('','dx','sn')),
  trial smallint not null default 1,
  value numeric not null,
  unique (test_session_id, athlete_id, test_code, side, trial)
);

-- =========================================================
-- SCHEDE (blocchi → sedute → esercizi) e registrazioni
-- =========================================================
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phase text,
  start_date date not null,
  weeks smallint not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.block_sessions (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.blocks(id) on delete cascade,
  label text not null,            -- es. 'A – Lunedì'
  weekday smallint not null default 1 check (weekday between 1 and 7),
  dates date[] not null default '{}',
  warmup text,
  notes text,
  sort smallint not null default 0
);

create table if not exists public.block_exercises (
  id uuid primary key default gen_random_uuid(),
  block_session_id uuid not null references public.block_sessions(id) on delete cascade,
  section text not null default 'Parte centrale',
  sort smallint not null default 0,
  name text not null,
  video_url text,
  tut text,
  intensity text,
  rest text,
  notes text,
  has_load boolean not null default true,
  prescriptions jsonb not null default '[]'::jsonb,   -- [{date:"2026-01-12", sets:"3", reps:"8", load:""}]
  variants jsonb not null default '{}'::jsonb         -- {"libero":"...", "palleggiatrice":"..."}
);

create table if not exists public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  block_exercise_id uuid not null references public.block_exercises(id) on delete cascade,
  week smallint,
  session_date date,
  sets smallint,
  reps text,
  load_kg numeric,
  substitute_name text,          -- solo admin
  notes text,
  modified boolean not null default false,
  reason text,
  updated_at timestamptz not null default now()
);
create unique index if not exists exercise_logs_unique_date on public.exercise_logs (athlete_id, block_exercise_id, session_date);

-- =========================================================
-- SICUREZZA (Row Level Security)
-- =========================================================
alter table public.profiles enable row level security;
alter table public.session_logs enable row level security;
alter table public.wellness enable row level security;
alter table public.matches enable row level security;
alter table public.test_sessions enable row level security;
alter table public.test_results enable row level security;
alter table public.blocks enable row level security;
alter table public.block_sessions enable row level security;
alter table public.block_exercises enable row level security;
alter table public.exercise_logs enable row level security;

-- profili: ognuna vede il proprio, l'admin vede e modifica tutti
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_admin on public.profiles;
create policy profiles_admin on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- dati personali: propri o admin
do $$
declare t text;
begin
  foreach t in array array['session_logs','wellness','test_results','exercise_logs'] loop
    execute format('drop policy if exists %1$s_own on public.%1$s', t);
    execute format('create policy %1$s_own on public.%1$s for all using (athlete_id = auth.uid() or public.is_admin()) with check (athlete_id = auth.uid() or public.is_admin())', t);
  end loop;
end $$;

-- i test li inserisce solo l'admin: le atlete leggono i propri
drop policy if exists test_results_own on public.test_results;
drop policy if exists test_results_read on public.test_results;
create policy test_results_read on public.test_results for select using (athlete_id = auth.uid() or public.is_admin());
drop policy if exists test_results_admin on public.test_results;
create policy test_results_admin on public.test_results for all using (public.is_admin()) with check (public.is_admin());

-- l'atleta non può impostare la sostituzione esercizio (solo admin)
create or replace function public.guard_substitute()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.substitute_name := null;
    else
      new.substitute_name := old.substitute_name;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists exercise_logs_guard on public.exercise_logs;
create trigger exercise_logs_guard before insert or update on public.exercise_logs
  for each row execute function public.guard_substitute();

-- tabelle comuni: tutte le utenti loggate leggono, solo admin scrive
do $$
declare t text;
begin
  foreach t in array array['matches','test_sessions','blocks','block_sessions','block_exercises'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (auth.uid() is not null)', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_write on public.%1$s for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- =========================================================
-- Indici
-- =========================================================
create index if not exists session_logs_date on public.session_logs (date);
create index if not exists wellness_date on public.wellness (date);
create index if not exists test_results_athlete on public.test_results (athlete_id);

-- =========================================================
-- Permessi per le API (necessari se il progetto non espone in automatico le nuove tabelle)
-- =========================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
