-- ============================================================
-- «Цифровой гардероб»: точечное ужесточение схемы на существующем проекте.
-- Выполнить один раз в Supabase → SQL Editor.
-- Для чистого проекта эти же ограничения уже есть в supabase/schema.sql.
-- ============================================================

-- 1. Сначала проверьте данные: все три запроса должны вернуть 0 строк.
--    Если строки есть, сократите названия/массивы вручную, иначе ALTER ниже
--    завершится ошибкой проверки.
select id, name
from public.items
where char_length(btrim(name)) > 100;

select id, cardinality(colors) as colors_count
from public.items
where cardinality(colors) > 10;

select id, cardinality(seasons) as seasons_count
from public.items
where cardinality(seasons) > 10;

-- 2. Ограничения длины названия и размеров массивов.
--    Старые check-ограничения не удаляем: новые добавляются рядом и только
--    ужесточают правила. Повторный запуск безопасен.
alter table public.items
  drop constraint if exists items_name_length_check,
  add constraint items_name_length_check
    check (char_length(btrim(name)) between 1 and 100),
  drop constraint if exists items_colors_limit_check,
  add constraint items_colors_limit_check
    check (cardinality(colors) between 1 and 10),
  drop constraint if exists items_seasons_limit_check,
  add constraint items_seasons_limit_check
    check (cardinality(seasons) between 1 and 10);

-- 3. Явно закрываем таблицы public для роли anon.
--    RLS уже фильтрует строки, но табличные привилегии закрываем отдельно.
revoke all on all tables in schema public from anon;
