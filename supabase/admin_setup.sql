-- ODV app – rende admin il tuo utente.
-- 1) Supabase → Authentication → Users → Add user → Create new user
--    Email:    alessandro@odv.example.com   (non serve che esista: è solo il formato interno)
--    Password: il tuo codice (almeno 6 caratteri)  –  spunta "Auto Confirm User"
-- 2) Poi incolla ed esegui questa query nel SQL Editor:

update public.profiles
set role = 'admin', username = 'alessandro', full_name = 'Alessandro Sampieri'
where id = (select id from auth.users where email = 'alessandro@odv.example.com');

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'alessandro@odv.example.com';
