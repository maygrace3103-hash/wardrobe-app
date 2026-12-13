# Архитектура: «Цифровой гардероб» (v2.1, Supabase + Open-Meteo)

Статус: v2.1, ветка `feat/weather-outfit-advisor`. Схема и политики — [supabase/schema.sql](./supabase/schema.sql), требования — [PRD.md](./PRD.md).

## 1. Назначение и границы

Одностраничное React-приложение для сборки сезонной капсулы из имеющихся вещей. Бэкенд — Supabase: Auth, Postgres и приватный Storage. Отдельного сервера приложения нет. Фронтенд — Vite SPA, собирается в `dist/`; данные и фото живут в Supabase между устройствами и переживают очистку браузера (при том же аккаунте). Погода запрашивается напрямую у публичного Open-Meteo и не хранится в базе.

Вне границ: OAuth-провайдеры, вход по одноразовому коду, перенос старых данных из `localStorage`, публичные ссылки на фото, Realtime-синхронизация, подробный/почасовой прогноз, история погоды, автотесты сверх unit-тестов и smoke-теста опубликованной версии.

## 2. Слои и структура

```
index.html
  └─ src/main.jsx
       └─ App.jsx
            ├─ AuthScreen.jsx            — вход, регистрация, «Забыли пароль?»
            ├─ PasswordRecoveryScreen.jsx — новый пароль после ссылки
            ├─ WardrobeScreen.jsx         — гардероб, категории и погодный фильтр
            │    └─ WeatherWidget.jsx     — город, погода, рекомендация
            │         └─ lib/weatherApi.js — Open-Meteo без API-ключей
            ├─ CapsuleScreen.jsx          — капсулы, состав, идеи образов
            ├─ LookbookBoardScreen.jsx    — конструктор и локальный стилист
            ├─ OutfitPanel.jsx            — «С чем носить»
            ├─ AddItemModal.jsx           — создание/редактирование вещи
            ├─ ProfileModal.jsx           — личный кабинет
            └─ useWardrobe.js             — сессия, данные, действия
                 ├─ lib/wardrobeApi.js    — Supabase-запросы, Storage, ошибки
                 │    └─ lib/supabase.js  — createClient(VITE_SUPABASE_*)
                 ├─ outfitEngine.js       — сочетаемость и комплекты
                 ├─ lib/lookbook.js       — слоты доски
                 ├─ lib/stylist.js        — локальный AI-анализ
                 └─ data/{meta,seed}.js   — справочники и демо-набор
```

| Слой | Модули | Ответственность | Не делает |
|---|---|---|---|
| UI | `App`, `screens/*`, `components/*` | Рендер, модалки, фильтры, drag&drop | Не вызывает Supabase напрямую |
| Состояние | `hooks/useWardrobe.js` | Сессия, профиль, вещи, капсулы, уведомления, загрузка | Не содержит SQL и маппинга строк |
| Доступ к данным | `lib/wardrobeApi.js` | CRUD, Storage, signed URL, маппинг, тексты ошибок | Не знает о React |
| Клиент | `lib/supabase.js` | Один экземпляр SDK, persistSession | Не содержит бизнес-логики |
| Погода | `lib/weatherApi.js`, `WeatherWidget.jsx` | Open-Meteo, WMO-коды, сезон, рекомендации, фильтр по сезону | Не пишет в Supabase и не блокирует гардероб |
| Правила | `outfitEngine.js`, `lib/lookbook.js`, `lib/stylist.js`, `data/meta.js` | Сочетаемость, слоты, анализ, справочники | Не трогают DOM и сеть |
| Валидация | `lib/auth.js` | Полы, email, пароль, профиль | Не проверяет пароль на сервере |

## 3. Конфигурация

`.env.local` (не коммитится, пример — `.env.example`):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon или publishable key>
```

`src/lib/supabase.js`:

```js
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
export const ITEM_PHOTOS_BUCKET = 'item-photos';
```

Если переменные не заданы, модуль бросает понятную ошибку при старте. Anon/publishable key считается публичным: безопасность обеспечивают RLS и Storage policies.

## 4. Схема данных

SQL — единственный источник истины, здесь краткая карта.

```
auth.users (Supabase)
  └─ public.profiles (id = auth.users.id)
       ├─ active_capsule_id ──┐
       ├─ public.items        │
       │    └─ public.capsule_items (item_id)
       └─ public.capsules ────┘
            └─ public.capsule_items (capsule_id)
```

- `profiles`: `id`, `name`, `gender`, `is_demo`, `active_capsule_id`, `created_at`.
- `items`: `id`, `user_id`, `name` (1–100), `category`, `colors[]` (1–10), `seasons[]` (1–10), `custom_color`, `image_path`, `image_has_alpha`, `created_at`.
- `capsules`: `id`, `user_id`, `name` (1–60), `created_at`; имя уникально у пользователя без учёта регистра.
- `capsule_items`: `capsule_id`, `item_id`, `position`; каскады при удалении капсулы/вещи.

Для существующего проекта те же ограничения и явный `revoke ... from anon` добавляет `supabase/security-hardening.sql`; `schema.sql` — для чистого проекта.

Триггер `handle_new_user` после вставки в `auth.users` создаёт профиль:

- обычный пользователь — `name` из `raw_user_meta_data->>'name'`, `gender` из metadata;
- анонимный — имя «Анна», пол `woman`, `is_demo = true`.

Триггер `check_active_capsule` не даёт поставить активной чужую капсулу.

## 5. RLS и права

RLS включён на всех таблицах. Каждая политика использует `(select auth.uid())`:

| Таблица | select | insert | update | delete |
|---|---|---|---|---|
| `profiles` | своя строка | своя строка | своя строка | нет (каскад из `auth.users`) |
| `items` | `user_id = auth.uid()` | `user_id = auth.uid()` | своя | своя |
| `capsules` | своя | своя | своя | своя |
| `capsule_items` | своя капсула и своя вещь | то же | то же | то же |

Политики не заменяют `GRANT`: в `schema.sql` добавлен явный блок `grant ... to authenticated` и `revoke all on all tables in schema public from anon`. Роль `anon` доступа к таблицам не имеет; анонимный пользователь Supabase Auth после `signInAnonymously()` получает роль `authenticated` и работает по тем же политикам.

## 6. Storage

- Bucket `item-photos`, приватный, лимит 2 МБ, MIME `image/jpeg` и `image/png`.
- Путь: `{auth.uid()}/{item_id}.jpg|png`.
- Политики `storage.objects` проверяют `(storage.foldername(name))[1] = auth.uid()::text` для select/insert/update/delete.
- `removeUniformBackground(imageData)` — чистая canvas-функция: оценивает цвет рамки, проверяет однородность и светлоту, делает flood-fill от краёв, смягчает alpha по цветовому расстоянию и возвращает `removed: false` для сложного/тёмного фона. Всё выполняется локально, без сетевых запросов, WASM и воркеров.
- `uploadItemPhoto(userId, itemId, dataUrl)`:
  1. `compressImageFile` уже сжал фото в браузере и при включённой опции убрал однотонный фон;
  2. data URL → Blob;
  3. PNG (прозрачность или удалённый фон) → `.png` и `image_has_alpha = true`, иначе JPEG → `.jpg`;
  4. `upload(path, blob, { contentType, upsert: true })`.
- `createSignedUrlMap(paths)` запрашивает `createSignedUrls` на 1 час; карта `path → signedUrl` подставляется в `item.imageDataUrl`. Интерфейс не знает, что URL временный.
- Удаление: `remove([path])` перед удалением строки `items`, при замене фото с другой расширением и при «Сбросить к демо». Ошибка Storage не блокирует удаление записи, но пишется в консоль.

## 7. Погодный слой Open-Meteo

Погода — необязательный внешний слой, который не участвует в авторизации, RLS и хранении гардероба. Он живёт в двух файлах:

```
src/lib/weatherApi.js       — fetch, WMO-коды, сезон, рекомендации
src/components/WeatherWidget.jsx — город, погода, загрузка/ошибка, кнопка фильтра
```

### 7.1. Запросы

```
Геокодинг:
GET https://geocoding-api.open-meteo.com/v1/search
    ?name=<город>&count=8&language=ru&format=json

Погода:
GET https://api.open-meteo.com/v1/forecast
    ?latitude=…&longitude=…
    &current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m
    &wind_speed_unit=ms&timezone=auto
```

API-ключи не нужны. Запрос уходит только с координатами города — ни email, ни имя, ни вещи, ни фото не передаются. Ответы не кэшируются в Supabase и не пишутся в `localStorage`. Город по умолчанию — Санкт-Петербург (`59.9386, 30.3141`), популярные города заданы в `POPULAR_CITIES`, поиск другого города — через `searchCities(query)`.

### 7.2. Нормализация

`fetchCurrentWeather(city)` возвращает:

```js
{
  city, temperature, apparentTemperature, weatherCode, windSpeed,
  observedAt, fetchedAt,
  descriptor: { label, icon, isPrecipitation, isSnow },
  season: { key, label, seasons, note },
  tips: string[],
  text
}
```

`weather_code` — WMO-код Open-Meteo. `WEATHER_CODES` переводит его в русское описание (`Ясно`, `Снег`, `Ливень`, `Гроза`…), группу для иконки и флаги осадков/снега. Неизвестный код получает безопасное описание «Погода без описания» и иконку облака.

### 7.3. Сезон и рекомендация

| Температура | `key` | Сезоны приложения | Смысл |
|---|---|---|---|
| `< +5 °C` | `winter` | `['winter']` | Тёплый верхний слой, закрытая обувь |
| `+5…+18 °C` | `demi` | `['spring', 'autumn']` | Лёгкий верхний слой, закрытая обувь |
| `> +18 °C` | `summer` | `['summer']` | Лёгкая одежда, возможна открытая обувь |

`buildWeatherAdvice` добавляет к базовой рекомендации:

- при снеге — закрытую нескользящую обувь;
- при дожде/ливне/грозе — зонт и закрытую обувь;
- при температуре ниже `+12 °C` — закрытую обувь;
- при температуре выше `+20 °C` — открытую обувь;
- при ветре `≥ 8 м/с` — дополнительный слой и устойчивую обувь;
- при разнице ощущаемой и фактической температуры `≥ 3 °C` — пояснение про ветер/влажность.

### 7.4. Состояние и фильтр

`WeatherWidget` держит `city`, `weather`, `status` (`loading` / `ready` / `error`), `error` и `reloadKey`. `useEffect` по `city`/`reloadKey` создаёт `AbortController`, поэтому смена города отменяет старый запрос. Ошибка показывается только внутри виджета с кнопкой «Повторить»; остальной экран гардероба не блокируется.

`WardrobeScreen` хранит `weatherPlan` (объект `season` из виджета) и вычисляет:

```js
items.filter((item) =>
  seasonsOverlap(getItemSeasons(item), weatherPlan.seasons),
);
```

Счётчики категорий и пустые состояния используют уже отфильтрованный список. «Внесезон» имеет все четыре сезона и поэтому остаётся в любой погоде. Фильтр сбрасывается кнопкой «Сбросить», при выборе скрытой вещи в панели «С чем носить» или при отсутствии подходящих вещей. В Supabase погодный фильтр не сохраняется.

## 8. Маппинг

Строка БД → объект интерфейса:

```js
mapItemRow(row, signedUrl) => {
  id, userId: row.user_id, name, category,
  colors: row.colors, seasons: row.seasons,
  customColor: row.custom_color,
  imageDataUrl: signedUrl,       // signed URL, не data URL
  imagePath: row.image_path,
  imageHasAlpha: row.image_has_alpha,
  createdAt: row.created_at
}
```

`mapProfileRow` добавляет к строке `profiles` email из `auth.users`, `provider` (`email` / `anonymous`) и переименовывает `is_demo` → `isDemo`, `active_capsule_id` → `activeCapsuleId`. `loadCapsules` собирает `itemIds` из `capsule_items`, отсортированных по `position`.

## 9. Потоки авторизации

### 9.1. Инициализация

```
createClient(persistSession: true)
  → onAuthStateChange
      INITIAL_SESSION / SIGNED_IN(session)
        → если authUser.id изменился: clear profile/items/capsules
        → setAuthUser
        → loadWardrobeData(user)
            → loadProfile(user) (при отсутствии — insert своей строки)
            → loadItems(user.id) → signed URLs
            → если is_demo && 0 вещей → seedDemoItems + повторный loadItems
            → loadCapsules(user.id) + capsule_items
        → setProfile / setItems / setCapsules
```

Пока `isAuthLoading` — экран «Подключаемся к Supabase», пока профиль не получен — «Загружаем гардероб». Ошибка загрузки показывает сообщение, «Повторить» и «Выйти».

### 9.2. Регистрация

```
validateRegistration
  → supabase.auth.signUp({ email, password, options: { data: { name, gender } } })
      → триггер handle_new_user создаёт profiles
      → session? да → SIGNED_IN → загрузка гардероба
                 нет → «подтвердите email» и возврат на вкладку «Вход»
```

Пустой `identities` у ответа трактуется как уже существующий email.

### 9.3. Вход

```
validateLogin → signInWithPassword → SIGNED_IN → loadWardrobeData
ошибка → humanizeSupabaseError → «Неверный email или пароль» в поле пароля
```

### 9.4. Восстановление пароля

```
«Забыли пароль?» → resetPasswordForEmail(email, { redirectTo: getAuthRedirectUrl() })
  → getAuthRedirectUrl() = new URL(import.meta.env.BASE_URL, origin)
  → письмо Supabase
  → переход по ссылке → detectSessionInUrl
  → событие PASSWORD_RECOVERY (и/или type=recovery в URL)
  → PasswordRecoveryScreen
  → updateUser({ password })
  → signOut({ scope: 'others' })
  → повторная загрузка профиля и гардероба → сессия остаётся
```

После сохранения или отмены URL очищается через `history.replaceState`, чтобы повторная загрузка не открывала форму снова.

### 9.5. Демо

```
signInAnonymously({ data: { name: 'Анна', gender: 'woman' } })
  → триггер: profiles(name='Анна', gender='woman', is_demo=true)
  → loadWardrobeData видит 0 items
  → seedDemoItems (14 строк, без фото)
  → повторное чтение items
```

Повторный вход не дублирует набор, потому что проверяется `items.length === 0`. Promise-замок в `wardrobeApi.js` защищает от двойного засеивания при StrictMode/повторном `SIGNED_IN`. Если Anonymous Sign-Ins выключены в Supabase, показывается ошибка с путём в настройки.

### 9.6. Выход

`signOut()` → событие `SIGNED_OUT` → очистка `authUser/profile/items/capsules`; `App` сбрасывает доску и модалки. Данные в Supabase не удаляются.

## 10. Потоки данных

### 10.1. Добавление вещи

```
AddItemModal (isSaving)
  → компрессия и опциональное удаление однотонного фона (compressImageFile)
  → onSubmit(form)
      → addItem(form) в useWardrobe
          → crypto.randomUUID() = item.id
          → если есть data URL: uploadItemPhoto → { path, hasAlpha }
          → insert items { id, user_id, ..., image_path, image_has_alpha }
          → createSignedUrl(path)
          → setItems([...items, item])
          → pushNotice('Вещь «…» сохранена')
      → App закрывает модалку, подсвечивает карточку, открывает панель
```

При ошибке на любом шаге форма остаётся заполненной; `AddItemModal` показывает `result.error` и общий notice. Если строка не вставилась после загрузки фото, объект удаляется из Storage.

### 10.2. Редактирование

- Новый data URL → upload с `upsert: true` в тот же путь; при смене расширения старый объект удаляется.
- Signed URL без изменений → `image_path` не трогаем.
- `imageDataUrl === null` → `image_path = null`, старый объект удаляется.
- После `update` строка маппится в объект, `setItems` заменяет по id. `App` переносит вещь в актуальный слот доски, если категория изменилась.

### 10.3. Удаление вещи

```
removeItem(itemId)
  → remove Storage(path) (best effort)
  → delete items where id and user_id
  → каскад удаляет capsule_items
  → setItems / setCapsules
```

### 10.4. Капсулы

- Создание: `insert capsules` → `update profiles.active_capsule_id` → локальное состояние.
- Удаление: `delete capsules` (каскад `capsule_items`) → при необходимости `active_capsule_id` на следующую капсулу.
- Активная: `update profiles.active_capsule_id`; ошибка политики/триггера возвращается пользователю.
- Состав: `replaceCapsuleItems` удаляет все строки капсулы и вставляет выбранные с `position`. Для точечного переключателя — `insertCapsuleItem` / `deleteCapsuleItem`.
- «Сбросить к демо»: удалить фото, `items`, `capsules`, вставить `SEED_ITEMS`, сбросить активную капсулу.

### 10.5. Профиль

`updateProfileRow` обновляет `profiles.name/gender`, затем `supabase.auth.updateUser({ data })` синхронизирует metadata. Ошибка metadata только логируется, профиль уже сохранён.

### 10.6. Конструктор

`lookbookLook` и `lookbookPositions` — состояние `App`, не пишутся ни в Supabase, ни в `localStorage`. Капсула переносит только предложенный состав. `imageHasAlpha` из БД позволяет показать тень по контуру без повторного анализа signed URL (canvas-проверка остаётся запасным вариантом для data URL).

## 11. Ошибки и устойчивость

`humanizeSupabaseError` переводит типовые ответы Supabase:

| Ответ | Текст |
|---|---|
| `Invalid login credentials` | «Неверный email или пароль» |
| `Email not confirmed` | «Подтвердите email по ссылке из письма…» |
| `User already registered` | «Пользователь с таким email уже зарегистрирован» |
| `anonymous_provider_disabled` | «Включите Anonymous Sign-Ins…» |
| `row-level security` / `permission denied` | «Нет доступа к данным…» |
| `Bucket not found` | «Выполните supabase/schema.sql…» |
| `Failed to fetch` | «Нет связи с Supabase…» |
| `duplicate key` | «Такая запись уже существует…» |

Дополнительно:

- `loadSeq` в `useWardrobe` отбрасывает устаревшие ответы при быстрой смене пользователя.
- Сетевые операции не блокируют рендер: кнопки форм показывают состояние сохранения.
- Ошибки Storage при удалении не мешают удалить запись; ошибки загрузки откатывают созданную строку/объект.
- Уведомление `notice` живёт 4,2 секунды; ошибки дополнительно остаются в форме.

## 12. Безопасность

- Пароли не покидают Supabase Auth в открытом виде и не хранятся приложением; FNV-1a и любые локальные хеши удалены.
- Сессия Supabase хранится в `localStorage` под ключом SDK (`sb-<ref>-auth-token`) — это стандартное поведение `persistSession: true`. Пользователи, пароли и гардероб туда не пишутся.
- Доступ к строкам и файлам ограничен RLS и Storage policies; клиентские фильтры — только UX.
- Anon/publishable key публичен по дизайну Supabase; service_role key в браузер не попадает.
- RLS дополнен явным `revoke all on all tables in schema public from anon`; названия вещей ограничены 100 символами, массивы цветов/сезонов — 10 элементами.
- `index.html` задаёт meta CSP (свои скрипты, Supabase, Open-Meteo, Google Fonts) и `referrer: no-referrer`. Production-политика строгая; dev-режим подменяет её через `vite.config.js`, чтобы работали React Refresh и HMR.
- Open-Meteo получает только координаты города. Email, профиль, вещи, капсулы и фото во внешний API не уходят; ключей и серверного прокси нет.
- Старый ключ `wardrobe.v1` не читается, поэтому старые данные не всплывают и не мешают.

## 13. Ограничения

- Signed URL действуют 1 час; после истечения нужно перезагрузить гардероб (повторный вход/перезагрузка вкладки).
- Нет Realtime: вторая вкладка увидит изменения после перезагрузки.
- Нет переноса данных из `localStorage`.
- Нет смены email, удаления аккаунта и OAuth в интерфейсе.
- SMTP, подтверждение email и Anonymous Sign-Ins настраиваются в панели Supabase; от этого зависят письма и демо-вход.
- Фото ограничены 2 МБ на объект; приложение сжимает их до 450 × 450 px, поэтому обычно заметно меньше. Отдельных серверных квот на количество вещей/фото у пользователя пока нет — это остаётся риском общего лимита проекта.
- Погода запрашивается при каждом открытии экрана «Гардероб», без кэша и серверного прокси. При недоступности Open-Meteo виджет показывает ошибку, но гардероб, капсулы и конструктор работают.
- Выбранный город и погодный фильтр живут в состоянии экрана и сбрасываются после перезагрузки; в Supabase они не сохраняются.

## 14. Проверка вручную

1. Выполнить `supabase/schema.sql` на чистом проекте. На существующем проекте выполнить блок `grant ... to authenticated` из раздела 5, если таблицы уже созданы.
2. Включить Email provider, Anonymous Sign-Ins; при необходимости отключить подтверждение email для локальной проверки.
3. Site URL и Redirect URLs: `http://127.0.0.1:5173`.
4. `pnpm install --frozen-lockfile && pnpm run build && pnpm run dev`.
5. Проверить регистрацию, вход, F5, выход/повторный вход, восстановление пароля.
6. Демо-вход: 14 вещей, `is_demo = true`, повторный вход без дублей.
7. Фото: JPG и PNG, bucket `item-photos`, signed URL, замена и удаление.
8. Ошибка сети при сохранении: форма сохраняет значения и позволяет повторить.
9. Второй аккаунт: не видит чужие вещи, капсулы и фото; прямые запросы к чужим id отклоняются.
10. Капсулы и «Сбросить к демо» затрагивают только текущего пользователя.
11. Погода: по умолчанию Санкт-Петербург; температура и описание совпадают с Open-Meteo; переключение города из списка и поиск работают.
12. Погодный фильтр: «Подобрать под погоду» оставляет вещи рекомендованных сезонов, «Внесезон» остаётся, счётчики пересчитываются; «Сбросить» возвращает весь гардероб.
13. Ошибка Open-Meteo: отключить сеть — виджет показывает сообщение и «Повторить», гардероб и остальные экраны продолжают работать.

## 15. Автоматические проверки

- `pnpm test` — unit-тесты Vitest в `src/` (движок сочетаний). Playwright-тесты из `e2e/` исключены в `vite.config.js`.
- `pnpm run test:smoke` — Playwright smoke-тест опубликованной версии (`e2e/smoke.spec.js`, браузер Chromium). Адрес берётся из `SMOKE_BASE_URL` (по умолчанию `https://maygrace3103-hash.github.io/wardrobe-app/`), учётные данные — из `SMOKE_TEST_EMAIL` и `SMOKE_TEST_PASSWORD`. Тест проверяет экран входа, авторизацию, загрузку гардероба, ответ Open-Meteo (город и температура) и переходы на вкладки «Капсула» и «Конструктор».
- В GitHub Actions задача `smoke` в `.github/workflows/deploy.yml` запускается после успешного `deploy` и получает `SMOKE_BASE_URL` из `page_url` деплоя; email и пароль тестового аккаунта хранятся в Actions Secrets. Трассировка Playwright отключена, чтобы пароль не попадал в артефакты.
