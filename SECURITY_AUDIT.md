# Аудит безопасности «Цифрового гардероба»

Дата: 13.12.2026. Версия: учебный демо-стенд v2.1. Область: репозиторий, Git-история, `.env.example`, Supabase RLS/Storage, клиентская сборка, вход, восстановление пароля, адреса возврата и GitHub Actions.

Аудит выполнялся в режиме чтения. Затем по согласованному списку внесены исправления F2, F3, F7, F9, F10 и правки прав CI. F1 оставлен как осознанный компромисс для демо-доступа проверяющих и peer review.

## 1. Проверенные контуры

| Контур | Что проверено | Итог |
|---|---|---|
| Секреты в репозитории | `.env.example`, `.gitignore`, `.env.local` | В репозитории только пустые заглушки. `.env.local` игнорируется и никогда не был в Git. В нём только `VITE_SUPABASE_URL` и публичный publishable-key. Service role key отсутствует. |
| Git-история | `git log --all`, поиск JWT/private key/service_role/`sb_secret` | Настоящих ключей и паролей нет. `service_role` встречается только в документации. В старой истории остался демо-пароль и FNV-1a — они не используются и не должны повторяться. |
| Клиентская сборка | `dist/`, `vite.config.js` | Нет source maps, service role key и private key. В бандле только публичные URL/ключ, как и задумано. |
| RLS таблиц | `supabase/schema.sql` | RLS включён на `profiles`, `items`, `capsules`, `capsule_items`. Политики ограничивают строки по `auth.uid()`, `capsule_items` проверяет владельца капсулы и вещи. |
| `anon` | живая проверка REST | `GET /rest/v1/items` с publishable-key вернул `401 permission denied for table items`. |
| Функции БД | `supabase/schema.sql` | `security definer`-функции имеют `search_path = public`; `execute` отозван у `public/anon/authenticated`. |
| Storage | `supabase/schema.sql` | Bucket `item-photos` приватный, 2 МБ на файл, JPEG/PNG; путь проверяется как `{auth.uid()}/...` для select/insert/update/delete. |
| Вход | `useWardrobe.js` | Ошибка входа обезличена; пароли хранит Supabase Auth; локальных хешей нет. |
| Восстановление | `useWardrobe.js`, deployed bundle | Redirect строится из `import.meta.env.BASE_URL`; в production это `/wardrobe-app/`. Это нужно продублировать в Supabase Site URL/Redirect URLs. |
| Сборка и зависимости | `pnpm audit`, lockfile | `pnpm audit` и `pnpm audit --prod` не нашли известных уязвимостей; lockfile и `--frozen-lockfile` используются. |
| XSS-поверхность | `src/` | Нет `dangerouslySetInnerHTML`, `innerHTML`, `eval`, пользовательских `href`. React экранирует данные. |
| Внешние запросы | `weatherApi.js` | Open-Meteo получает только координаты; email, профиль, вещи и фото не уходят. |
| Локальная обработка фото | `imageUtils.js` | Удаление однотонного фона выполняется через HTML5 Canvas, без fetch, WASM, воркеров и сторонних доменов; CSP не нарушается. |
| CI-секреты | `.github/workflows/deploy.yml` | Smoke-секреты передаются только на шаг Playwright; трассировка отключена, учётные данные не логируются. |

## 2. Внесённые исправления

### F2. Ограничения размеров полей

- В `src/lib/wardrobeApi.js` добавлены `ITEM_NAME_MAX_LENGTH = 100`, `CAPSULE_NAME_MAX_LENGTH = 60`, `ITEM_COLLECTION_MAX_LENGTH = 10` и проверки перед `insertItemRow`, `updateItemRow` и `insertCapsule`.
- В `supabase/schema.sql` у `items.name` теперь `1–100`, у `colors`/`seasons` — `1–10`; добавлен `revoke all on all tables in schema public from anon`.
- Для существующего проекта создан `supabase/security-hardening.sql`: проверки данных, `ALTER TABLE` с ограничениями и `REVOKE`.
- В `src/lib/wardrobeApi.test.js` добавлены тесты на отклонение длинного названия и больших массивов.

### F3 и F10. Восстановление пароля и сессии

- `useWardrobe.js` при смене `authUser.id` и при `PASSWORD_RECOVERY` очищает `profile/items/capsules` до загрузки нового пользователя.
- После успешного `updatePassword` вызывается `signOut({ scope: 'others' })`, затем гардероб перезагружается через `loadWardrobe(authUser)`.
- `AGENTS.md` и `PRD.md` синхронизированы с фактическим `getAuthRedirectUrl()` на основе `import.meta.env.BASE_URL`.

### F7. Referer и CSP

- В `index.html` добавлены `<meta name="referrer" content="no-referrer">` и production-CSP с `default-src 'self'`, Supabase (`https://*.supabase.co`), Open-Meteo и Google Fonts.
- `script-src 'self'` не разрешает inline-скрипты в production; стили React/Radix разрешены через `style-src 'unsafe-inline'`.
- В `vite.config.js` добавлен serve-only плагин, который подменяет CSP на совместимую с React Refresh и WebSocket HMR. Production-сборка остаётся строгой.

### F9. Время жизни signed URL

- `SIGNED_URL_TTL_SECONDS` уменьшен с 24 часов до 1 часа (`60 * 60`).
- Тест в `src/lib/wardrobeApi.test.js` обновлён на `3_600`.
- Документация (`AGENTS`, `PRD`, `ARCHITECTURE`) синхронизирована.

### Минимальные права GitHub Actions

- В `.github/workflows/deploy.yml` верхнеуровневые права теперь только `contents: read`.
- `pages: write` и `id-token: write` выдаются только задаче `deploy`.
- `actions/configure-pages` перенесён в `deploy`, чтобы `check` и `smoke` не требовали прав Pages.

## 3. Принятый компромисс: F1

Для учебного демо-стенда **осознанно оставлены включёнными**:

- открытая регистрация (`disable_signup = false`);
- анонимный демо-вход (`anonymous_users`) и автосев 14 вещей;
- автоматическое подтверждение email (`mailer_autoconfirm = true`);
- отсутствие CAPTCHA.

Причина: проверяющим и peer review нужен быстрый вход без почты. Риск принят временно: возможны массовые анонимные аккаунты и рост базы. На время демо рекомендуется следить за `Auth users`/`items`/Storage usage и установить Supabase spend cap. Перед реальным публичным запуском эти настройки нужно пересмотреть: включить подтверждение email, CAPTCHA/rate limits, выключить anonymous или закрыть демо флагом.

## 4. Остаточные риски и backlog

- Нет автоматического теста изоляции двух аккаунтов и Storage в CI — ручная матрица RLS остаётся обязательной.
- Политика паролей всё ещё допускает 6 символов; нет MFA и проверки утечек.
- Сессия хранится в `localStorage` на общем origin GitHub Pages; для реального запуска желателен отдельный домен/поддомен.
- Recovery/signup используют implicit flow; для защиты от login CSRF стоит рассмотреть PKCE.
- Регистрация сообщает о существующем email — остаётся перечисление пользователей.
- Неизвестные ошибки Supabase показываются пользователю как есть.
- GitHub Actions не прибиты к SHA; добавлены только минимальные права.
- Site URL/Redirect URLs, CAPTCHA, SMTP и MFA проверяются в панели Supabase, а не в коде.

## 5. Проверка после деплоя

1. Выполнить `supabase/security-hardening.sql` в SQL Editor. Если на проекте ещё не применялся блок `grant ... to authenticated` из `schema.sql`, выполнить и его. Сначала добиться, чтобы все три проверочных `select` вернули 0 строк.
2. В Supabase выставить Site URL и Redirect URLs ровно на `https://maygrace3103-hash.github.io/wardrobe-app/`; не использовать широкие wildcard.
3. Запросить сброс пароля тестового аккаунта, открыть ссылку в чистом профиле, сменить пароль и убедиться, что гардероб открылся, а другие сессии завершились.
4. Проверить заголовки и meta: `curl -I https://maygrace3103-hash.github.io/wardrobe-app/` для HSTS/служебных заголовков и `curl -s https://maygrace3103-hash.github.io/wardrobe-app/ | grep -E 'Content-Security-Policy|name="referrer"'` для meta. На GitHub Pages X-Frame-Options по-прежнему недоступен.
5. Создать двух тестовых пользователей и прогнать матрицу RLS/Storage: чужой профиль, вещь, капсула, `capsule_items`, `active_capsule_id`, signed URL и загрузка в чужую папку должны быть отклонены.
6. Проверить, что при 11 цветах/сезонах и названии длиннее 100 символов клиент и БД отклоняют запись.

## 6. Локальные проверки

- `pnpm test` — 5 файлов, 55 тестов, все прошли.
- `pnpm run build` — production-сборка успешна.
- `pnpm run test:smoke` против локальной production-сборки (`http://127.0.0.1:4173/`) — 1 тест прошёл: вход, погодный виджет, «Капсула» и «Конструктор».
- Страница в dev-режиме и production-preview открывается без ошибок CSP в консоли.
- В браузере проверено: чекбокс «Удалить однотонный фон» включён, тестовое фото с ровным светлым фоном сохраняется как PNG с alpha, после снятия галочки — как JPEG; ошибок в консоли нет.
