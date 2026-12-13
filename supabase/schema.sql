-- =====================================================================
-- Tandem : schéma complet Supabase
-- À coller tel quel dans Supabase > SQL Editor > New query > Run.
-- Le script peut être relancé : il ne casse pas les données existantes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Fonctions utilitaires
-- ---------------------------------------------------------------------

-- Met à jour updated_at à chaque écriture (heure du serveur : sert à la synchro).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Espace couple et profils
-- ---------------------------------------------------------------------

create table if not exists public.couples (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Nous deux',
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url   text,
  theme        text not null default 'kea'
               check (theme in ('kea', 'jura', 'polynesie', 'nuit', 'pastel')),
  couple_id    uuid references public.couples (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists profiles_couple_idx on public.profiles (couple_id);

-- Identifiant de l'espace de l'utilisateur connecté.
create or replace function public.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select couple_id from public.profiles where id = auth.uid();
$$;

-- Vrai si l'utilisateur connecté fait partie de l'espace donné.
create or replace function public.is_couple_member(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target is not null and exists (
    select 1 from public.profiles where id = auth.uid() and couple_id = target
  );
$$;

-- Création automatique du profil à la première connexion Google.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'given_name',
      split_part(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), ' ', 1),
      ''
    ),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. Données partagées
--    Chaque ligne : id créé sur le téléphone (hors ligne), couple_id,
--    updated_at (synchro) et deleted_at (suppression logique).
-- ---------------------------------------------------------------------

create table if not exists public.event_categories (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  color      text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0,
  is_default boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.shift_templates (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  start_time time not null,
  end_time   time not null, -- si end_time <= start_time, le créneau finit le lendemain (ex. Nuit)
  color      text not null default '#4A6FA5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.wish_categories (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  emoji      text not null default '✨',
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.wishes (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples (id) on delete cascade,
  category_id uuid references public.wish_categories (id) on delete set null,
  title       text not null check (char_length(title) between 1 and 120),
  description text,
  location    text,
  budget      smallint check (budget between 1 and 4), -- 1 = €, 4 = €€€€
  is_favorite boolean not null default false,
  status      text not null default 'todo' check (status in ('todo', 'done')),
  done_on     date,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table if not exists public.events (
  id                uuid primary key default gen_random_uuid(),
  couple_id         uuid not null references public.couples (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 120),
  notes             text,
  -- Toute la journée : start_at = minuit local du 1er jour, end_at = minuit local du lendemain du dernier jour.
  start_at          timestamptz not null,
  end_at            timestamptz not null,
  all_day           boolean not null default false,
  category_id       uuid references public.event_categories (id) on delete set null,
  visibility        text not null default 'shared' check (visibility in ('shared', 'personal')),
  owner_id          uuid references auth.users (id) on delete set null default auth.uid(),
  shift_template_id uuid references public.shift_templates (id) on delete set null,
  batch_id          uuid, -- événements créés ensemble par la saisie en masse
  wish_id           uuid references public.wishes (id) on delete set null,
  created_by        uuid references auth.users (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  check (end_at >= start_at)
);

create table if not exists public.memories (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples (id) on delete cascade,
  wish_id     uuid references public.wishes (id) on delete cascade,
  notes       text,
  happened_on date not null default current_date,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table if not exists public.memory_photos (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references public.couples (id) on delete cascade,
  memory_id    uuid not null references public.memories (id) on delete cascade,
  storage_path text not null, -- "<couple_id>/<memory_id>/<photo_id>.jpg" dans le bucket photos
  size_bytes   integer not null default 0 check (size_bytes >= 0),
  width        integer,
  height       integer,
  sort_order   integer not null default 0,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

-- Index pour la synchro (changements depuis la dernière fois) et les requêtes courantes.
create index if not exists event_categories_sync_idx on public.event_categories (couple_id, updated_at);
create index if not exists shift_templates_sync_idx on public.shift_templates (couple_id, updated_at);
create index if not exists wish_categories_sync_idx on public.wish_categories (couple_id, updated_at);
create index if not exists wishes_sync_idx on public.wishes (couple_id, updated_at);
create index if not exists events_sync_idx on public.events (couple_id, updated_at);
create index if not exists events_range_idx on public.events (couple_id, start_at);
create index if not exists events_batch_idx on public.events (batch_id) where batch_id is not null;
create index if not exists events_wish_idx on public.events (wish_id) where wish_id is not null;
create index if not exists memories_sync_idx on public.memories (couple_id, updated_at);
create index if not exists memory_photos_sync_idx on public.memory_photos (couple_id, updated_at);

-- Triggers updated_at
do $$
declare t text;
begin
  foreach t in array array['couples', 'profiles', 'event_categories', 'shift_templates', 'wish_categories',
                           'wishes', 'events', 'memories', 'memory_photos']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before insert or update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Row Level Security : seuls les 2 membres d'un espace voient ses données
-- ---------------------------------------------------------------------

alter table public.couples enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "membres : lecture" on public.couples;
create policy "membres : lecture" on public.couples
  for select to authenticated using (public.is_couple_member(id));

drop policy if exists "membres : renommer" on public.couples;
create policy "membres : renommer" on public.couples
  for update to authenticated using (public.is_couple_member(id)) with check (public.is_couple_member(id));

-- Les profils : le sien et celui de son ou sa partenaire.
drop policy if exists "profils : lecture" on public.profiles;
create policy "profils : lecture" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_couple_member(couple_id));

drop policy if exists "profils : modifier le sien" on public.profiles;
create policy "profils : modifier le sien" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- On ne change pas d'espace par une simple mise à jour : uniquement via create_couple / join_couple.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, theme) on public.profiles to authenticated;

revoke insert, update, delete on public.couples from anon, authenticated;
grant select on public.couples to authenticated;
grant update (name) on public.couples to authenticated;

do $$
declare t text;
begin
  foreach t in array array['event_categories', 'shift_templates', 'wish_categories', 'wishes', 'events',
                           'memories', 'memory_photos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "membres du couple" on public.%I', t);
    execute format('create policy "membres du couple" on public.%I for all to authenticated
                    using (public.is_couple_member(couple_id))
                    with check (public.is_couple_member(couple_id))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Données par défaut d'un nouvel espace
-- ---------------------------------------------------------------------

create or replace function public.seed_couple(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c_voyages uuid := gen_random_uuid();
  c_nature uuid := gen_random_uuid();
  c_sport uuid := gen_random_uuid();
  c_restos uuid := gen_random_uuid();
  c_culture uuid := gen_random_uuid();
  c_cocooning uuid := gen_random_uuid();
  c_creatif uuid := gen_random_uuid();
  c_fetes uuid := gen_random_uuid();
  c_famille uuid := gen_random_uuid();
begin
  -- Catégories du calendrier : Travail + les mêmes que les envies (même id, voir src/data/categories.ts).
  insert into public.event_categories (couple_id, name, color, sort_order, is_default) values
    (target, 'Travail', '#4A6FA5', 0, true);

  insert into public.shift_templates (couple_id, name, start_time, end_time, color, sort_order) values
    (target, 'Matin',   '06:00', '14:00', '#E8A33D', 0),
    (target, 'Journée', '09:00', '17:00', '#4A6FA5', 1),
    (target, 'Soir',    '14:00', '22:00', '#C2603A', 2),
    (target, 'Nuit',    '21:00', '07:00', '#3B3F7A', 3);

  insert into public.wish_categories (id, couple_id, name, emoji, sort_order) values
    (c_voyages,   target, 'Voyages',                   '✈️', 0),
    (c_nature,    target, 'Sorties & nature',          '🌲', 1),
    (c_sport,     target, 'Sport & sensations',        '🧗', 2),
    (c_restos,    target, 'Restos & bars',             '🍽️', 3),
    (c_culture,   target, 'Culture & visites',         '🏛️', 4),
    (c_cocooning, target, 'Soirées cocooning & jeux',  '🛋️', 5),
    (c_creatif,   target, 'Créatif & apprentissages',  '🎨', 6),
    (c_fetes,     target, 'Fêtes & traditions',        '🎉', 7),
    (c_famille,   target, 'Nous deux & famille',       '💞', 8);

  insert into public.event_categories (id, couple_id, name, color, sort_order) values
    (c_voyages,   target, 'Voyages',                   '#E2B33C', 1),
    (c_nature,    target, 'Sorties & nature',          '#4F8A3C', 2),
    (c_sport,     target, 'Sport & sensations',        '#C0392B', 3),
    (c_restos,    target, 'Restos & bars',             '#D35400', 4),
    (c_culture,   target, 'Culture & visites',         '#9C5BA5', 5),
    (c_cocooning, target, 'Soirées cocooning & jeux',  '#8D6E63', 6),
    (c_creatif,   target, 'Créatif & apprentissages',  '#00727E', 7),
    (c_fetes,     target, 'Fêtes & traditions',        '#E7A6BA', 8),
    (c_famille,   target, 'Nous deux & famille',       '#E74C3C', 9);

  insert into public.wishes (couple_id, category_id, title, location, budget) values
    -- Voyages
    (target, c_voyages, 'Explorer Madère', 'Portugal', 4),
    (target, c_voyages, 'Explorer les Pouilles', 'Italie', 4),
    (target, c_voyages, 'Explorer la Corse', 'Corse', 3),
    (target, c_voyages, 'Explorer la Polynésie', 'Polynésie française', 4),
    (target, c_voyages, 'Explorer la Sardaigne', 'Italie', 4),
    (target, c_voyages, 'Explorer Pompéi/Naples', 'Italie', 3),
    (target, c_voyages, 'Explorer Rome', 'Italie', 3),
    (target, c_voyages, 'Explorer la Suisse', 'Suisse', 3),
    (target, c_voyages, 'Faire un vélotrip', null, 2),
    -- Sorties & nature
    (target, c_nature, 'Gouffre de Poudrey', 'Étalans (Doubs)', 2),
    (target, c_nature, 'Randonnées (Lods, Baume-les-Messieurs, Montferrand…)', 'Doubs et Jura', 1),
    (target, c_nature, 'Aprem chill en bord de rivière (lecture, baignade)', null, 1),
    (target, c_nature, 'Observatoire pour voir les étoiles', null, 2),
    (target, c_nature, 'Cueillette de châtaignes', null, 1),
    (target, c_nature, 'Aller aux champignons', null, 1),
    -- Sport & sensations
    (target, c_sport, 'Initiation tir à l''arc', null, 2),
    (target, c_sport, 'Badminton', null, 1),
    (target, c_sport, 'Aller courir', null, 1),
    (target, c_sport, 'Sortie kayak', null, 2),
    (target, c_sport, 'Canyoning', null, 3),
    (target, c_sport, 'Karting', null, 2),
    (target, c_sport, 'Rulantica', 'Rust (Allemagne)', 3),
    (target, c_sport, 'Snorkeling', null, 2),
    (target, c_sport, 'Aller nager', null, 1),
    -- Restos & bars
    (target, c_restos, 'Café-librairie à Besançon', 'Besançon', 1),
    (target, c_restos, 'Aller au Record (bar)', 'Besançon', 2),
    (target, c_restos, 'Manger au Bouillon de Besançon', 'Besançon', 2),
    (target, c_restos, 'Manger à Pizza Piano', 'Besançon', 2),
    (target, c_restos, 'Manger au Comtois', 'Besançon', 2),
    -- Culture & visites
    (target, c_culture, 'Aller voir le kea à la citadelle', 'Citadelle de Besançon', 2),
    (target, c_culture, 'Visiter les Salines', 'Salins-les-Bains / Arc-et-Senans', 2),
    (target, c_culture, 'Festival Montreux Comedy', 'Montreux (Suisse)', 3),
    -- Soirées cocooning & jeux
    (target, c_cocooning, 'Binge-watcher Game of Thrones (et autres séries)', 'À la maison', 1),
    (target, c_cocooning, 'Revoir tous les Harry Potter', 'À la maison', 1),
    (target, c_cocooning, 'Blind test', null, 1),
    (target, c_cocooning, 'Soirée jeux de société', 'À la maison', 1),
    (target, c_cocooning, 'Soirée jeux vidéo (Mario Kart, Smash…)', 'À la maison', 1),
    (target, c_cocooning, 'Soirée Lego', 'À la maison', 2),
    (target, c_cocooning, 'Quizzbox', null, 2),
    -- Créatif & apprentissages
    (target, c_creatif, 'Initiation danse de salon', null, 2),
    (target, c_creatif, 'Play-back de doublage', null, 1),
    (target, c_creatif, 'Apprendre l''espagnol', null, 1),
    (target, c_creatif, 'Apprendre le tahitien', null, 1),
    (target, c_creatif, 'Poterie', null, 2),
    (target, c_creatif, 'Café céramique', null, 2),
    (target, c_creatif, 'Écrire une histoire', null, 1),
    -- Fêtes & traditions
    (target, c_fetes, 'Fêter Halloween', null, 1),
    (target, c_fetes, 'Fêter Noël', null, 2),
    (target, c_fetes, 'Fêter le Nouvel An', null, 2),
    (target, c_fetes, 'Marché de Noël', null, 1),
    -- Nous deux & famille
    (target, c_famille, 'Rencontrer nos familles respectives', null, 2);
end;
$$;
revoke all on function public.seed_couple(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Création et jonction d'un espace (code à 6 caractères)
-- ---------------------------------------------------------------------

-- Code lisible : sans 0/O ni 1/I/L pour éviter les confusions.
create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.couples where invite_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.create_couple(couple_name text default 'Nous deux')
returns public.couples
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  result public.couples;
begin
  if me is null then
    raise exception 'Connexion requise' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles where id = me and couple_id is not null) then
    raise exception 'Vous faites déjà partie d''un espace' using errcode = 'P0001';
  end if;

  insert into public.profiles (id) values (me) on conflict (id) do nothing;

  insert into public.couples (name, invite_code, created_by)
  values (coalesce(nullif(trim(couple_name), ''), 'Nous deux'), public.generate_invite_code(), me)
  returning * into result;

  update public.profiles set couple_id = result.id where id = me;
  perform public.seed_couple(result.id);
  return result;
end;
$$;

create or replace function public.join_couple(code text)
returns public.couples
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  target public.couples;
  members integer;
begin
  if me is null then
    raise exception 'Connexion requise' using errcode = '28000';
  end if;

  select * into target from public.couples where invite_code = upper(trim(code)) for update;
  if not found then
    raise exception 'Code introuvable' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.profiles where id = me and couple_id = target.id) then
    return target; -- déjà membre
  end if;
  if exists (select 1 from public.profiles where id = me and couple_id is not null) then
    raise exception 'Vous faites déjà partie d''un espace' using errcode = 'P0001';
  end if;

  select count(*) into members from public.profiles where couple_id = target.id;
  if members >= 2 then
    raise exception 'Cet espace a déjà deux membres' using errcode = 'P0003';
  end if;

  insert into public.profiles (id) values (me) on conflict (id) do nothing;
  update public.profiles set couple_id = target.id where id = me;
  return target;
end;
$$;

revoke all on function public.create_couple(text) from public, anon;
revoke all on function public.join_couple(text) from public, anon;
grant execute on function public.create_couple(text) to authenticated;
grant execute on function public.join_couple(text) to authenticated;
revoke all on function public.generate_invite_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Stockage des photos (bucket privé "photos")
--    Chemin d'un fichier : <couple_id>/<memory_id>/<photo_id>.jpg
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos : lecture couple" on storage.objects;
create policy "photos : lecture couple" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_couple_id()::text);

drop policy if exists "photos : ajout couple" on storage.objects;
create policy "photos : ajout couple" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_couple_id()::text);

drop policy if exists "photos : modification couple" on storage.objects;
create policy "photos : modification couple" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_couple_id()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_couple_id()::text);

drop policy if exists "photos : suppression couple" on storage.objects;
create policy "photos : suppression couple" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_couple_id()::text);

-- Espace utilisé (affiché dans Réglages) : octets des photos du couple et du bucket entier.
create or replace function public.storage_usage()
returns table (couple_bytes bigint, bucket_bytes bigint, photo_count bigint)
language sql
stable
security definer
set search_path = public, storage
as $$
  select
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (
      where (storage.foldername(o.name))[1] = public.my_couple_id()::text), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint,
    count(*) filter (where (storage.foldername(o.name))[1] = public.my_couple_id()::text)
  from storage.objects o
  where o.bucket_id = 'photos' and public.my_couple_id() is not null;
$$;
revoke all on function public.storage_usage() from public, anon;
grant execute on function public.storage_usage() to authenticated;

-- ---------------------------------------------------------------------
-- 8. Anti-pause : appelée tous les 3 jours par GitHub Actions
-- ---------------------------------------------------------------------

create or replace function public.keep_alive()
returns timestamptz
language sql
stable
as $$
  select now();
$$;
grant execute on function public.keep_alive() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. Temps réel : diffuser les changements aux deux téléphones
-- ---------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['couples', 'profiles', 'event_categories', 'shift_templates', 'wish_categories',
                           'wishes', 'events', 'memories', 'memory_photos']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Rappels d'événements
--     Android : programmés sur le téléphone. Web (iPhone) : la fonction
--     send-reminders, lancée chaque minute par pg_cron, envoie des Web Push.
-- ---------------------------------------------------------------------

-- Minutes avant le début, ex. « 60,1440 » (voir src/lib/reminders.ts)
alter table public.events add column if not exists reminders text;
do $$
begin
  alter table public.events add constraint events_reminders_format
    check (reminders is null or reminders ~ '^[0-9]{1,5}(,[0-9]{1,5}){0,19}$');
exception when duplicate_object then null;
end;
$$;
create index if not exists events_reminders_idx on public.events (start_at)
  where reminders is not null and deleted_at is null;

-- Abonnements Web Push (un par navigateur / iPhone)
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  couple_id  uuid not null references public.couples (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_couple_idx on public.push_subscriptions (couple_id);
drop trigger if exists set_updated_at on public.push_subscriptions;
create trigger set_updated_at before insert or update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
drop policy if exists "mes abonnements" on public.push_subscriptions;
create policy "mes abonnements" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_couple_member(couple_id));
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Rappels déjà envoyés (évite les doublons) : réservé au serveur
create table if not exists public.reminder_log (
  event_id uuid not null references public.events (id) on delete cascade,
  minutes  integer not null,
  due_at   timestamptz not null,
  sent_at  timestamptz not null default now(),
  primary key (event_id, minutes, due_at)
);
alter table public.reminder_log enable row level security;
revoke all on public.reminder_log from anon, authenticated;

-- Clés VAPID (signature des Web Push), créées par la fonction au premier lancement
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.push_keys (
  id          integer primary key default 1 check (id = 1),
  public_key  text not null, -- clé publique brute en base64url (côté navigateur)
  private_key text not null, -- paire complète au format JWK (JSON)
  created_at  timestamptz not null default now()
);

create or replace function public.vapid_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public_key from private.push_keys where id = 1;
$$;
revoke all on function public.vapid_public_key() from public, anon;
grant execute on function public.vapid_public_key() to authenticated;

create or replace function public.vapid_keys()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private_key from private.push_keys where id = 1;
$$;
revoke all on function public.vapid_keys() from public, anon, authenticated;
grant execute on function public.vapid_keys() to service_role;

-- Enregistre les clés si aucune n'existe ; renvoie celles qui sont gardées.
create or replace function public.store_vapid_keys(pub text, priv text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.push_keys (id, public_key, private_key) values (1, pub, priv)
  on conflict (id) do nothing;
  return (select private_key from private.push_keys where id = 1);
end;
$$;
revoke all on function public.store_vapid_keys(text, text) from public, anon, authenticated;
grant execute on function public.store_vapid_keys(text, text) to service_role;

-- Droits du serveur (fonction send-reminders, rôle service_role) : lire les événements,
-- les abonnements, et tenir le journal. Les projets Supabase récents ne les donnent plus d'office.
grant usage on schema public to service_role;
grant select on public.events to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert, update on public.reminder_log to service_role;

-- Tâche planifiée : appelle la fonction send-reminders chaque minute.
do $$
begin
  create extension if not exists pg_cron;
  create schema if not exists extensions;
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise warning 'pg_cron / pg_net indisponibles (%) : activez-les dans Database › Extensions', sqlerrm;
end;
$$;

create or replace function public.schedule_reminders(fn_url text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if fn_url !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/send-reminders$' then
    raise exception 'URL de fonction inattendue : %', fn_url;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'tandem-reminders';
  perform cron.schedule(
    'tandem-reminders',
    '* * * * *',
    format(
      'select net.http_post(url := %L, body := ''{}''::jsonb, headers := ''{"Content-Type": "application/json"}''::jsonb, timeout_milliseconds := 25000)',
      fn_url
    )
  );
end;
$$;
revoke all on function public.schedule_reminders(text) from public, anon, authenticated;
grant execute on function public.schedule_reminders(text) to service_role;

-- ---------------------------------------------------------------------
-- 11. Rappels de médicaments
--     Deux prises par jour, à des heures qui suivent le créneau de travail
--     du jour (Matin, Journée, Soir, Nuit ou aucun). La fonction send-reminders
--     crée chaque prise à son heure et relance tant qu'elle n'a pas de réponse.
-- ---------------------------------------------------------------------

-- Réglage personnel (chacun active pour lui-même)
create table if not exists public.med_settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  couple_id  uuid not null references public.couples (id) on delete cascade,
  enabled    boolean not null default false,
  updated_at timestamptz not null default now()
);
drop trigger if exists set_updated_at on public.med_settings;
create trigger set_updated_at before insert or update on public.med_settings
  for each row execute function public.set_updated_at();
alter table public.med_settings enable row level security;
drop policy if exists "mon réglage" on public.med_settings;
create policy "mon réglage" on public.med_settings
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_couple_member(couple_id));
grant select, insert, update on public.med_settings to authenticated;
-- Soutien : être prévenu (sans pouvoir répondre) aux heures des prises de l'autre
alter table public.med_settings add column if not exists follow boolean not null default false;

-- Prises : créées par le serveur, validées par la personne (« pris » / « pas pris »)
create table if not exists public.med_doses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  day          date not null,          -- jour (heure de Paris)
  slot         smallint not null check (slot in (1, 2)),
  shift        text not null,          -- matin, journee, soir, nuit, repos
  due_at       timestamptz not null,
  status       text not null default 'pending' check (status in ('pending', 'taken', 'skipped', 'missed')),
  answered_at  timestamptz,
  sent_count   integer not null default 0,
  last_sent_at timestamptz,
  token        uuid not null default gen_random_uuid(), -- réponse depuis la notification (navigateur)
  created_at   timestamptz not null default now(),
  unique (user_id, day, slot)
);
create index if not exists med_doses_pending_idx on public.med_doses (user_id, due_at) where status = 'pending';
alter table public.med_doses enable row level security;
-- Chacun voit ses prises et celles de l'autre (lecture seule) ; seule la personne concernée répond.
drop policy if exists "mes prises" on public.med_doses;
create policy "mes prises" on public.med_doses
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = med_doses.user_id and p.couple_id = public.my_couple_id())
  );
revoke all on public.med_doses from anon, authenticated;
grant select (id, user_id, day, slot, shift, due_at, status, answered_at) on public.med_doses to authenticated;

-- Réponse depuis l'app : seulement pour ses propres prises
create or replace function public.answer_med_dose(dose_id uuid, taken boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  result text;
begin
  update public.med_doses
     set status = case when taken then 'taken' else 'skipped' end,
         answered_at = now()
   where id = dose_id and user_id = auth.uid()
  returning status into result;
  if result is null then
    raise exception 'prise introuvable';
  end if;
  return result;
end;
$$;
revoke all on function public.answer_med_dose(uuid, boolean) from public, anon;
grant execute on function public.answer_med_dose(uuid, boolean) to authenticated;

grant select on public.med_settings to service_role;
grant select on public.profiles to service_role;

-- Effacer son propre historique de prises
create or replace function public.clear_my_med_doses()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.med_doses where user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.clear_my_med_doses() from public, anon;
grant execute on function public.clear_my_med_doses() to authenticated;
grant select, insert, update on public.med_doses to service_role;
grant select on public.shift_templates to service_role;
