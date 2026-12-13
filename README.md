# Цифровой гардероб

Веб-приложение для управления гардеробом: инвентарь вещей, сезонные капсулы,
автоматический подбор совместимых вещей и готовых комплектов, а также
конструктор образов с локальным разбором стилиста.

## Возможности

- Гардероб с фильтрами по шести категориям, фото вещей и редактированием.
- Локальное удаление однотонного светлого фона у фото: прозрачный PNG для
  конструктора и переключатель в форме для сложных фонов.
- Настоящая авторизация Supabase: регистрация и вход по email и паролю,
  восстановление пароля по ссылке из письма.
- Быстрый демо-вход через анонимного пользователя Supabase; при первом входе
  загружается профиль «Анна» с 14 вещами.
- Капсулы: создание, наполнение вещами, крупные карточки состава с превью,
  статистика и идеи образов.
- Погодный виджет Open-Meteo: город, температура, ветер, рекомендация по слоям
  и кнопка «Подобрать под погоду» с фильтром по сезону.
- Подбор сочетаний: совместимые вещи и автоматически собранные комплекты.
- Конструктор образов: студийная доска, перетаскивание, масштаб, поворот,
  наложение слоёв и локальный AI-анализ образа.
- Профиль, вещи и капсулы хранятся в Supabase Postgres; фотографии — в приватном
  Storage bucket `item-photos`. Доступ ограничен RLS, фото открываются по
  временным signed URL.

## Стек

React 19, Vite 7, JavaScript (JSX), Tailwind CSS 4, Radix UI / shadcn-подобные
компоненты, lucide-react, `@supabase/supabase-js`. Пакетный менеджер — pnpm.

## Требования

- Node.js `^20.19.0` или `>=22.12.0`.
- pnpm 11+ (версия проекта закреплена в `package.json` через `packageManager`).
- Проект Supabase и выполненная схема [supabase/schema.sql](./supabase/schema.sql).
- Доступ в интернет к Open-Meteo для виджета погоды; API-ключи не нужны.

Если pnpm ещё не включён, используйте Corepack:

```bash
corepack enable
```

## Настройка Supabase

1. Создайте проект в Supabase.
2. В **SQL Editor** выполните `supabase/schema.sql` на чистом проекте.
   На существующем проекте дополнительно выполните блок
   `grant ... to authenticated` из раздела RLS и
   [`supabase/security-hardening.sql`](./supabase/security-hardening.sql):
   он добавляет ограничения длины/массивов и явный `revoke ... from anon`.
3. В **Authentication → Providers** включите Email и Anonymous Sign-Ins.
4. В **Authentication → URL Configuration** укажите Site URL и Redirect URLs:
   `http://127.0.0.1:5173`.
5. Скопируйте `.env.example` в `.env.local` и заполните:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon или publishable key>
   ```

`.env.local` в `.gitignore`; service role key в приложении не используется.

## Локальный запуск

```bash
pnpm install
pnpm run dev
```

Приложение откроется по адресу <http://127.0.0.1:5173/>.

На Windows можно дважды кликнуть `start.bat` в корне проекта: он проверит
Node.js и pnpm, при необходимости установит зависимости и откроет браузер.

## Сборка и предпросмотр

```bash
pnpm run build     # production-сборка в dist/
pnpm run preview   # локальный предпросмотр сборки
```

В CI используйте `pnpm install --frozen-lockfile` и `pnpm run build`.

## Тесты

Unit-тесты логики сочетаемости:

```bash
pnpm test
```

Smoke-тест опубликованной версии (Playwright + Chromium) проверяет экран входа,
вход по email и паролю, загрузку гардероба, ответ Open-Meteo (город и
температура) и переходы на вкладки «Капсула» и «Конструктор». Перед первым
запуском установите браузер:

```bash
pnpm exec playwright install chromium
pnpm run test:smoke
```

Учётные данные тестового аккаунта задаются только через окружение запуска и
не хранятся в репозитории:

```bash
SMOKE_TEST_EMAIL="<тестовый email>" \
SMOKE_TEST_PASSWORD="<пароль>" \
pnpm run test:smoke
```

В PowerShell:

```powershell
$env:SMOKE_TEST_EMAIL = "<тестовый email>"
$env:SMOKE_TEST_PASSWORD = "<пароль>"
pnpm run test:smoke
```

Адрес по умолчанию — <https://maygrace3103-hash.github.io/wardrobe-app/>;
другой адрес можно передать через `SMOKE_BASE_URL`. Тест не выводит учётные
данные в журнал, а трассировка Playwright отключена, чтобы пароль не попадал
в артефакты.

## Публикация на GitHub Pages

Workflow `.github/workflows/deploy.yml` запускает тесты и сборку при `pull_request`, а при push в `main` дополнительно публикует `dist/` на GitHub Pages. После успешного деплоя задача `smoke` прогоняет Playwright-тест по опубликованному адресу (он берётся из `page_url` деплоя) и загружает отчёт как артефакт.

- Адрес проекта: <https://maygrace3103-hash.github.io/wardrobe-app/>.
- В GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
- В GitHub: **Settings → Secrets and variables → Actions** добавьте `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SMOKE_TEST_EMAIL` и `SMOKE_TEST_PASSWORD`.
- В Supabase: **Authentication → URL Configuration** добавьте `https://maygrace3103-hash.github.io/wardrobe-app/` в Site URL и Redirect URLs.
- CI задаёт `VITE_BASE_PATH=/wardrobe-app/`; локальные `pnpm dev` и `pnpm build` используют корень `/`.

Локальная проверка production-сборки с подпутем:

```bash
VITE_BASE_PATH=/wardrobe-app/ pnpm run build
pnpm run preview
```

## Демо-профиль

Кнопка «Быстрый демо-вход» вызывает `signInAnonymously()`. Supabase создаёт
анонимного пользователя, триггер задаёт имя «Анна», пол «woman» и
`is_demo = true`, а приложение при первом входе загружает 14 стартовых вещей.
Пароли приложение не хранит: авторизацию, письма и восстановление пароля
полностью выполняет Supabase Auth.

## Документация

- [`PRD.md`](./PRD.md) — требования и границы текущей версии.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — устройство приложения, данные, RLS и Storage.
- [`supabase/schema.sql`](./supabase/schema.sql) — таблицы, триггеры, политики, bucket.
- [`supabase/security-hardening.sql`](./supabase/security-hardening.sql) — миграция ограничений и `revoke` для существующего проекта.
- [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) — отчёт аудита, внесённые исправления и принятые компромиссы.
- [`DESIGN.md`](./DESIGN.md) и [`DESIGN_PLAN.md`](./DESIGN_PLAN.md) — дизайн-система.
- [`AGENTS.md`](./AGENTS.md) — правила работы над проектом.
