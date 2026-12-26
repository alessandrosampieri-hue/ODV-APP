-- ODV app – aggiornamento 010: peso/elastico per ogni serie
-- Da incollare in Supabase → SQL Editor → New query → Run. Si può rieseguire.

-- tipo di carico che l'atleta registra: kg o colore dell'elastico
alter table public.block_exercises add column if not exists load_type text not null default 'kg';
alter table public.block_exercises drop constraint if exists block_exercises_load_type_check;
alter table public.block_exercises add constraint block_exercises_load_type_check check (load_type in ('kg','elastico'));

-- valori di ogni serie: [{"kg": 40, "band": null}, ...]
alter table public.exercise_logs add column if not exists set_data jsonb;
