-- ============================================================
-- «Цифровой гардероб»: схема PostgreSQL, триггеры, RLS и Storage.
-- Выполнить один раз в Supabase → SQL Editor на чистом проекте.
-- Клиентские ключи (Project URL и anon/publishable key) в этот файл
-- не попадают: они лежат в .env.local.
-- ============================================================

-- ============================================================
-- 1. Профили (1:1 с auth.users)
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Гость' check (char_length(name) between 1 and 40),
  gender text check (gender in ('woman', 'man')),
  is_demo boolean not null default false,
  active_capsule_id uuid,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 2. Вещи
-- ============================================================
create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (
    category in ('tops', 'shirts_sweaters', 'outerwear', 'bottom', 'shoes', 'accessory')
  ),
  colors text[] not null default '{}'::text[] check (cardinality(colors) between 1 and 10),
  seasons text[] not null default '{}'::text[] check (cardinality(seasons) between 1 and 10),
  custom_color jsonb,
  image_path text,
  image_has_alpha boolean not null default false,
  created_at timestamptz not null default now()
);

create index items_user_created_idx
  on public.items (user_id, created_at);

-- ============================================================
-- 3. Капсулы
-- ============================================================
create table public.capsules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

-- Название капсулы уникально у пользователя без учёта регистра.
create unique index capsules_user_name_ci_idx
  on public.capsules (user_id, lower(btrim(name)));

-- ============================================================
-- 4. Состав капсулы (многие ко многим)
-- ============================================================
create table public.capsule_items (
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  position int not null default 0,
  primary key (capsule_id, item_id)
);

create index capsule_items_item_idx
  on public.capsule_items (item_id);

-- Активная капсула: FK добавляем после capsules, чтобы не было цикла при создании.
alter table public.profiles
  add constraint profiles_active_capsule_fk
  foreign key (active_capsule_id) references public.capsules(id) on delete set null;

-- ============================================================
-- 5. Профиль создаётся автоматически при регистрации
-- ============================================================
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, gender, is_demo)
  values (
    new.id,
    case
      when new.is_anonymous then 'Анна'
      else coalesce(nullif(btrim(new.raw_user_meta_data->>'name'), ''), 'Гость')
    end,
    case
      when new.is_anonymous then 'woman'
      when new.raw_user_meta_data->>'gender' in ('woman', 'man')
        then new.raw_user_meta_data->>'gender'
      else null
    end,
    coalesce(new.is_anonymous, false)
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============================================================
-- 6. Активная капсула должна принадлежать тому же пользователю
-- ============================================================
drop trigger if exists profiles_check_active_capsule on public.profiles;
drop function if exists public.check_active_capsule();

create or replace function public.check_active_capsule()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.active_capsule_id is not null and not exists (
    select 1
    from public.capsules c
    where c.id = new.active_capsule_id
      and c.user_id = new.id
  ) then
    raise exception 'Активная капсула не принадлежит пользователю';
  end if;
  return new;
end;
$$;

revoke all on function public.check_active_capsule() from public, anon, authenticated;

create trigger profiles_check_active_capsule
before insert or update of active_capsule_id on public.profiles
for each row execute function public.check_active_capsule();

-- ============================================================
-- 7. Row Level Security
-- ============================================================
alter table public.profiles      enable row level security;
alter table public.items         enable row level security;
alter table public.capsules      enable row level security;
alter table public.capsule_items enable row level security;

-- Политики RLS фильтруют строки, но табличные привилегии Postgres выдаются
-- отдельно. Явно разрешаем их роли authenticated. Анонимные пользователи
-- Supabase Auth после signInAnonymously тоже получают роль authenticated,
-- а роль anon доступа к таблицам не имеет.
-- Если таблицы уже созданы, на существующем проекте достаточно выполнить
-- только этот блок grant.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, update, delete on public.capsules to authenticated;
grant select, insert, update, delete on public.capsule_items to authenticated;

-- Явно убираем доступ роли anon даже к будущим/случайно появившимся таблицам.
-- RLS уже блокирует строки, но табличные привилегии должны быть закрыты отдельно.
revoke all on all tables in schema public from anon;

-- ---------- profiles: только своя строка ----------
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- delete профиля не разрешаем: аккаунт удаляется через auth.users (каскад).

-- ---------- items: полный CRUD только своих вещей ----------
create policy "items_select_own" on public.items
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "items_insert_own" on public.items
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "items_update_own" on public.items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "items_delete_own" on public.items
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- capsules: полный CRUD только своих капсул ----------
create policy "capsules_select_own" on public.capsules
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "capsules_insert_own" on public.capsules
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "capsules_update_own" on public.capsules
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "capsules_delete_own" on public.capsules
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- capsule_items: доступ, только если свои и капсула, и вещь ----------
create policy "capsule_items_select_own" on public.capsule_items
  for select to authenticated
  using (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  );

create policy "capsule_items_insert_own" on public.capsule_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  );

create policy "capsule_items_update_own" on public.capsule_items
  for update to authenticated
  using (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  );

create policy "capsule_items_delete_own" on public.capsule_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.capsules c
      where c.id = capsule_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  );

-- ============================================================
-- 8. Storage: приватный bucket для фото вещей
--    Путь файла: {auth.uid()}/{item_id}.jpg|png
--    RLS на storage.objects уже включён Supabase.
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'item-photos',
  'item-photos',
  false,
  2097152,
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "item_photos_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "item_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "item_photos_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "item_photos_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
