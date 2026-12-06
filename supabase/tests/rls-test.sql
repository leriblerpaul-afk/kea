-- Scénario : Alice crée l'espace, Bob le rejoint, Ève (intruse) ne voit rien.
\set ON_ERROR_STOP 1
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"full_name":"Alice Martin","avatar_url":"https://x/a.png"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"given_name":"Bob"}'),
  ('00000000-0000-0000-0000-00000000000e', '{"name":"Eve"}');

select display_name, avatar_url from public.profiles order by display_name;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select invite_code ~ '^[A-HJKMNP-Z2-9]{6}$' as code_ok from public.create_couple('Paul & Kéa') \gset
select :'code_ok' as code_valide;
select count(*) as categories_evt from public.event_categories;
select count(*) as categories_envies from public.wish_categories;
select count(*) as envies from public.wishes;
select count(*) as creneaux from public.shift_templates;
select invite_code from public.couples \gset

-- Bob rejoint avec le code en minuscules
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select name from public.join_couple(lower(:'invite_code'));
select count(*) as envies_vues_par_bob from public.wishes;
select count(*) as profils_vus_par_bob from public.profiles;
-- Bob crée un événement, Alice le modifie (upsert)
insert into public.events (id, couple_id, title, start_at, end_at)
  select '11111111-1111-1111-1111-111111111111', public.my_couple_id(), 'Ciné', now(), now() + interval '2 hours';

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.events (id, couple_id, title, start_at, end_at, created_by)
  select '11111111-1111-1111-1111-111111111111', public.my_couple_id(), 'Ciné + resto', now(), now() + interval '3 hours',
         '00000000-0000-0000-0000-00000000000b'
  on conflict (id) do update set title = excluded.title, end_at = excluded.end_at;
select title from public.events;

-- Photo dans le dossier du couple
insert into storage.objects (bucket_id, name, metadata)
  select 'photos', public.my_couple_id() || '/m1/p1.jpg', '{"size": 250000}';
select * from public.storage_usage();

-- Ève : ne voit rien, ne peut pas rejoindre (2 membres), ne peut pas écrire ni lire les photos
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000e';
select count(*) as envies_vues_par_eve from public.wishes;
select count(*) as evenements_vus_par_eve from public.events;
select count(*) as photos_vues_par_eve from storage.objects;
select count(*) as profils_vus_par_eve from public.profiles;
\set ON_ERROR_STOP 0
select public.join_couple(:'invite_code');
update public.profiles set couple_id = (select id from public.couples limit 1) where id = auth.uid();
insert into public.wishes (couple_id, title) select id, 'Intrusion' from public.couples;
insert into storage.objects (bucket_id, name, metadata) values ('photos', 'xxx/p.jpg', '{}');
\set ON_ERROR_STOP 1
reset role;
select count(*) as intrusions from public.wishes where title = 'Intrusion';
select count(*) as tables_temps_reel from pg_publication_tables where pubname = 'supabase_realtime';
set role anon;
select public.keep_alive() is not null as keep_alive_ok;
