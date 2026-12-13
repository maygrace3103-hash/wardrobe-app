# Архитектура: «Цифровой гардероб» (v1.52)

Документ описывает, как устроено демо-приложение после Этапа 7.5: локальная авторизация, редактирование вещей, бережное сжатие фото с сохранением прозрачности PNG, личный кабинет и «Конструктор образов» — ручной флэтлей-холст с несколькими вещами в одной группе, свободным масштабом/поворотом и локальным AI-анализом без внешних API. Автоудаление фона и автоматическая сборка в конструкторе отсутствуют. 3D-примерочная и зависимость `three` отсутствуют. Поддерживаются пароль, код из письма и имитация Google / Яндекс. Продуктовые требования — в [PRD.md](./PRD.md), визуальный язык — в [DESIGN.md](./DESIGN.md).

## 1. Назначение и стек

- React 19 + Vite 7, JavaScript (JSX), без TypeScript и без роутера.
- Tailwind CSS v4 + shadcn/ui-компоненты в `src/components/ui/*.jsx`, иконки `lucide-react`.
- «Конструктор образов» — чистая React-доска без WebGL: `src/lib/lookbook.js` описывает пять групп и массивы id в каждой, `src/lib/stylist.js` содержит локальный AI-анализ собранного вручную образа; перетаскивание, масштаб и поворот работают на Pointer Events и процентах от холста. В одной группе можно держать несколько вещей. На холст попадают только вещи с фото. `src/utils/imageUtils.js` сжимает фото до 450×450 и сохраняет прозрачность PNG, а `imageHasTransparency` помогает выбрать drop-shadow по контуру или скругление с мягкой тенью. Зависимости `three`, `@react-three/fiber`, `.glb`-модели и `public/models/` в проекте отсутствуют.
- Один браузерный origin, один ключ `localStorage` — бэкенда, сети и аккаунтов на сервере нет.
- Демо-пользователь `user-demo` («Анна»), обычные пользователи создаются локально на этом устройстве.
- Тесты на этапе v1 не пишутся; проверка — сборка `pnpm build` и сценарии из раздела 8 PRD.

## 2. Схема приложения

```
┌──────────────────────────────── App.jsx ────────────────────────────────┐
│                                                                         │
│  useWardrobe() ───────────────────────────────────────────────────────┐ │
│  │ store = { version, session, users, items, capsules,                 │ │
│  │           activeCapsuleByUser }                                     │ │
│  │                                                                     │ │
│  │ auth: register / login / requestEmailCode / loginWithCode /        │ │
│  │       loginWithProvider / demoLogin / logout / updateProfile        │ │
│  │ data: addItem / updateItem / removeItem / createCapsule / …         │ │
│  └─────────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  session == null?                                                        │
│    ├─ да  → <AuthScreen />  (пароль, код из письма, Google/Яндекс, демо) │
│    └─ нет → основной интерфейс App.jsx                                   │
│              ├─ topbar: ГАРДЕРОБ / КАПСУЛА / КОНСТРУКТОР + профиль + Выйти │
│              ├─ <WardrobeScreen />  items, capsules текущего userId      │
│              ├─ <CapsuleScreen />   capsules, capsuleItems              │
│              ├─ <LookbookBoardScreen /> look, positions, AI-разбор      │
│              ├─ <OutfitPanel />     выбранная вещь + совместимые         │
│              ├─ <AddItemModal />    новая вещь / редактирование          │
│              └─ <ProfileModal />    имя, пол, способ входа, статистика   │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                    один JSON-объект, один ключ
                                   ▼
                 localStorage["wardrobe.v1"] (version 11)
```

Ключевое решение: **единый state и единая запись**. Сессия, профили, вещи и капсулы лежат в одном объекте, поэтому не бывает состояния, когда сессия уже сменилась, а гардероб ещё записан от старого пользователя.

## 3. Карта модулей

```
index.html
src/
  main.jsx                  — точка входа React
  App.jsx                   — auth-гейт, шапка, три экрана, модалки, lookbookLook/positions
  styles.css                — токены Studio Lookbook, карточки, панель, профиль, конструктор, AI-разбор
  hooks/
    useWardrobe.js          — единственный persisted-хук: auth + данные + updateProfile/updateItem
  lib/
    auth.js                 — полы, провайдеры, email, FNV-1a-хеш, генератор кода, валидация
    storage.js              — ключ, версия 11, seed, demo-профиль, чтение/запись, usage, sanitize
    lookbook.js             — пять групп доски, массивы id, маппинг категорий, сборочные хелперы
    stylist.js              — локальный AI-анализ: индекс, палитра, рекомендации
    utils.js                — cn()
  utils/
    imageUtils.js           — compressImageFile (JPEG/PNG 450×450) + imageHasTransparency
  components/
    AuthScreen.jsx          — пароль, код из письма, OAuth-окно выбора аккаунта, демо-вход
    ItemCard.jsx            — карточка вещи; imageDataUrl, Pencil, «На доску»
    AddItemModal.jsx        — универсальная форма новой/существующей вещи + фото
    ProfileModal.jsx        — личный кабинет: имя, пол, email, провайдер, статистика
    CapsulePickerModal.jsx  — выбор состава капсулы
    OutfitPanel.jsx         — панель «С чем носить»
    OutfitList.jsx          — карточки готовых комплектов + «На доску»
    ui/                     — button, input, label, tabs, toggle-group, select, dialog, …
  screens/
    WardrobeScreen.jsx      — сетка, фильтры по категориям, пустой гардероб и CTA добавления
    CapsuleScreen.jsx       — капсулы, статистика, идеи образов
    LookbookBoardScreen.jsx — AI-панель, капсульный образ, гардероб, холст и перетаскивание
  data/
    meta.js                 — категории, сезоны, палитра, свой цвет, getItemImage
    seed.js                 — 14 демо-вещей (SEED_ITEMS)
  outfitEngine.js           — чистый движок сочетаемости
```

### Ответственность слоёв

| Слой | Модули | Что делает | Чего не делает |
|---|---|---|---|
| UI | `App`, `screens/*`, `components/*` | Рендер, локальные фильтры, модалки, формы, наведение образа | Не пишет в `localStorage` напрямую |
| Состояние | `hooks/useWardrobe.js` | Auth-действия, CRUD, `updateItem`, `updateProfile`, фильтрация по `userId`, запись store | Не рисует интерфейс |
| Хранилище | `lib/storage.js` | Ключ, версия, seed, sanitize, миграция, лимит, `getStorageUsage` | Не содержит React |
| Правила | `lib/auth.js`, `lib/lookbook.js`, `lib/stylist.js`, `outfitEngine.js`, `data/meta.js` | Валидация, группы доски, сочетаемость, индекс, справочники | Не трогают DOM и storage |
| Стилист | `lib/stylist.js` | Локальный анализ: индекс сочетаемости, палитра, сезон, слои, текстовая рекомендация | Не делает сетевых запросов и не пишет store |
| Медиа | `utils/imageUtils.js` | Сжатие фото через canvas в JPEG или PNG с сохранением прозрачности, определение прозрачности | Не сохраняет файл сам |

## 4. Модель хранения

### 4.1. Схема (псевдо-TS)

```ts
type Store = {
  version: 11;
  session: Session | null;
  users: User[];
  items: Item[];
  capsules: Capsule[];
  activeCapsuleByUser: Record<string, string | null>;
};

type Session = {
  userId: string;
  startedAt: string; // ISO 8601
};

type User = {
  id: string;            // "user-<uuid>" | "user-demo"
  name: string;          // 1–40 символов
  email: string;         // lower-case, уникальный
  passwordHash: string | null; // null для provider "code" | "google" | "yandex"
  provider: "email" | "code" | "google" | "yandex";
  gender: "woman" | "man";
  isDemo: boolean;
  createdAt: string;     // ISO 8601
};

type Item = {
  id: string;            // "item-<uuid>" | "<userId>-seed-N"
  userId: string;
  name: string;
  category: "tops" | "shirts_sweaters" | "outerwear" | "bottom" | "shoes" | "accessory";
  colors: string[];      // 1+ id палитры; может включать "custom"
  seasons: string[];     // 1+ из "winter" | "spring" | "summer" | "autumn"
  createdAt: string;     // ISO 8601
  imageDataUrl: string | null; // JPEG или PNG с прозрачностью, "data:image/png;base64,…"
  customColor?: {        // только если colors содержит "custom"
    name: string;
    hue?: number;        // 0–359
    style?: "pastel" | "bright" | "dark" | "muted";
  };
};

// Только состояние App, не пишется в localStorage
type LookbookLook = {
  top: string[];       // tops / shirts_sweaters
  layer: string[];     // outerwear, второй слой
  bottom: string[];
  shoes: string[];
  accessory: string[];
};

type LookbookTransform = {
  x: number;           // % от ширины холста
  y: number;           // % от высоты холста
  width: number;       // % от ширины холста
  scale: number;       // 0.5–1.6
  rotation: number;    // градусы, 0–359
};

type LookbookPositions = Record<string, LookbookTransform>; // ключ — Item.id

type Capsule = {
  id: string;            // "capsule-<uuid>"
  userId: string;
  name: string;
  itemIds: string[];     // ссылки на Item.id
};
```

### 4.2. Реальный JSON из `localStorage`

Ниже — фактическая структура ключа `wardrobe.v1` после входа, добавления одной вещи и создания капсулы (значения сокращены только в комментариях, JSON валиден):

```json
{
  "version": 11,
  "session": {
    "userId": "user-56d71405-a3f2-489f-a9cd-9407614d10ef",
    "startedAt": "2026-11-22T14:35:09.703Z"
  },
  "users": [
    {
      "id": "user-demo",
      "name": "Анна",
      "email": "demo@wardrobe.app",
      "passwordHash": "fnv1a-7cb4883c365becc0",
      "provider": "email",
      "gender": "woman",
      "isDemo": true,
      "createdAt": "2026-01-10T09:00:00.000Z"
    },
    {
      "id": "user-56d71405-a3f2-489f-a9cd-9407614d10ef",
      "name": "Мария",
      "email": "maria@test.ru",
      "passwordHash": "fnv1a-2b07a05ee9366e22",
      "provider": "email",
      "gender": "woman",
      "isDemo": false,
      "createdAt": "2026-11-22T14:35:09.703Z"
    },
    {
      "id": "user-code-demo",
      "name": "Кирилл",
      "email": "kirill@test.ru",
      "passwordHash": null,
      "provider": "code",
      "gender": "man",
      "isDemo": false,
      "createdAt": "2026-11-22T14:42:10.004Z"
    },
    {
      "id": "user-google-demo",
      "name": "Александра",
      "email": "aleksandra@gmail.com",
      "passwordHash": null,
      "provider": "google",
      "gender": "woman",
      "isDemo": false,
      "createdAt": "2026-11-22T14:48:31.517Z"
    }
  ],
  "items": [
    {
      "id": "user-demo-seed-1",
      "userId": "user-demo",
      "name": "Белая футболка",
      "category": "tops",
      "colors": ["white"],
      "seasons": ["spring", "summer", "autumn", "winter"],
      "createdAt": "2026-01-10T09:00:00.000Z",
      "imageDataUrl": null
    },
    {
      "id": "item-ea6f89bf-77c7-499a-af01-b472bc4c4bf0",
      "userId": "user-56d71405-a3f2-489f-a9cd-9407614d10ef",
      "name": "Бургунди блуза",
      "category": "shirts_sweaters",
      "colors": ["custom", "white"],
      "seasons": ["spring", "summer", "autumn"],
      "createdAt": "2026-11-22T14:36:02.118Z",
      "imageDataUrl": null,
      "customColor": {
        "name": "Бургунди",
        "hue": 345,
        "style": "dark"
      }
    }
  ],
  "capsules": [
    {
      "id": "capsule-297d43c6-b19b-4749-af00-9ad79925020e",
      "userId": "user-56d71405-a3f2-489f-a9cd-9407614d10ef",
      "name": "Офис",
      "itemIds": ["item-ea6f89bf-77c7-499a-af01-b472bc4c4bf0"]
    }
  ],
  "activeCapsuleByUser": {
    "user-demo": null,
    "user-56d71405-a3f2-489f-a9cd-9407614d10ef": "capsule-297d43c6-b19b-4749-af00-9ad79925020e",
    "user-code-demo": null,
    "user-google-demo": null
  }
}
```

### 4.3. Пример вещи с фотографией

```json
{
  "id": "item-9f1c…",
  "userId": "user-demo",
  "name": "Белая футболка",
  "category": "tops",
  "colors": ["white"],
  "seasons": ["spring", "summer", "autumn", "winter"],
  "createdAt": "2026-01-10T09:00:00.000Z",
  "imageDataUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA…"
}
```

`imageDataUrl` — необязательное поле вещи. `compressImageFile(file)` уменьшает изображение до 450 × 450 px и проверяет alpha: если прозрачные пиксели есть, возвращает PNG `image/png` с прозрачностью (при необходимости уменьшая его до ~300 КБ), иначе заливает белую подложку и кодирует JPEG 0.78. Автоудаления фона нет — вырезанное фото пользователь загружает сам. `ItemCard` рисует `<img className="object-cover">` на месте плашки; при `null` остаются ряд цветовых маркеров и подпись «Без фото». `LookbookBoardScreen` показывает фото прямо на холсте без белой карточки и подписи: прозрачный PNG получает `drop-shadow` по контуру, непрозрачное фото — `rounded-xl` и мягкую прямоугольную тень. Вещи без фото на холст не попадают. Старое `photo` из версий 8–10 `sanitizeItem` переносит в `imageDataUrl`.

## 5. Потоки данных

### 5.1. Первый запуск

```
App mount
  → useWardrobe: readStore()
      → localStorage["wardrobe.v1"] отсутствует → null
  → createInitialStore()
      → users: [createDemoUser()]
      → items: createSeedItems("user-demo")  // 14 вещей, imageDataUrl: null
      → capsules: []
      → activeCapsuleByUser: { "user-demo": null }
      → session: null
  → useEffect(writeStore) → localStorage["wardrobe.v1"]
  → currentUser = null → <AuthScreen />
```

### 5.2. Регистрация

```
AuthScreen submit
  → validateRegistration(name, email, password, gender)
  → useWardrobe.register()
      → нормализация email и проверка уникальности среди users
      → user = { id: "user-<uuid>", passwordHash: hashPassword(email, password), provider: "email", gender, … }
      → store.users.push(user)
      → store.session = { userId: user.id, startedAt: now }
      → store.activeCapsuleByUser[user.id] = null
  → writeStore()
  → currentUser найден → гардероб (пустой у нового профиля)
```

Пароль в store не попадает: сохраняется только `fnv1a-…` от `email::password`.

### 5.3. Вход по паролю

```
AuthScreen submit
  → validateLogin()
  → user = users.find(normalizeEmail(user.email) === normalizeEmail(email))
  → hashPassword(email, password) === user.passwordHash ?
      ├─ нет → { ok:false, error:"Неверный email или пароль" }, store не меняется
      └─ да  → store.session = { userId: user.id, startedAt: now }
  → writeStore() → currentUser → гардероб пользователя
```

### 5.4. Вход по коду из письма

```
AuthScreen: способ «По коду из письма»

Шаг 1 — «Отправить код»
  → validateEmail(email)
  → requestEmailCode({ email })
      → нормализация email
      → existing = users.find(email)
      → code = createEmailCode()            // 4 цифры, 1000–9999
      → return { email, code, isNewUser: !existing,
                 suggestedName: existing?.name ?? suggestNameFromEmail(email) }
  → AuthScreen хранит код только в состоянии компонента и показывает плашку
    «Имитация письма: код показан здесь только для проверки»

Шаг 2 — «Войти по коду» / «Создать профиль и войти»
  → loginWithCode({ email, expectedEmail, code, expectedCode, name, gender })
      → email и код валидны, normal(email) === normal(expectedEmail),
        code === expectedCode
      ├─ existing найден → store.session = { userId: existing.id, … }
      └─ нового нет → validateProfile(name, gender)
                    → user = { provider: "code", passwordHash: null, gender, … }
                    → users.push(user), session, activeCapsuleByUser[user.id] = null
  → writeStore() → гардероб
```

Код не сохраняется в `localStorage`: после F5 его нужно запросить заново. «Отправить новый код» генерирует новую четвёрку, «Изменить email» возвращает к шагу 1.

### 5.5. Вход через Google / Яндекс

```
AuthScreen: «Продолжить с Google» / «Продолжить с Яндекс»
  → открывается Dialog выбранного провайдера
  → providerProfiles = users.filter(u => u.provider === provider)
  → если providerProfiles пуст → сразу шаг ввода email, иначе шаг «Выберите аккаунт»

Первый шаг — «Выберите аккаунт»
  → клик по сохранённому профилю
  → loginWithProvider({ provider, userId })
      → пользователь существует и его provider совпадает
      → store.session = { userId, startedAt: now }

Кнопка «Использовать другой аккаунт» → шаг email
  → ввод email, «Продолжить»
  → loginWithProvider({ provider, email })
      → validateEmail(email)

      ├─ email уже есть среди users (любой provider)
      │    → store.session = { userId: existing.id, startedAt: now }

      └─ email новый
           → { ok: false, needsProfile: true, email } → шаг «Новый аккаунт»
           → имя + пол → «Создать аккаунт и войти»
           → loginWithProvider({ provider, email, name, gender })
               → validateProfile(name, gender)
               → user = { email, provider, passwordHash: null, gender, … }
               → users.push(user), session, activeCapsuleByUser[user.id] = null
  → writeStore() → пустой гардероб нового профиля
```

Внешний OAuth-сервис не вызывается, письма и токены не создаются. Список «Выберите аккаунт» — это локальные пользователи, созданные ранее через тот же провайдер; вход по уже введённому email работает для любого сохранённого локального профиля. Назад из шага email возвращает к выбору аккаунта, из шага «Новый аккаунт» — к вводу email.

### 5.6. Быстрый демо-вход

```
demoLogin()
  → ensureDemoProfile(store): если "user-demo" нет — добавить профиль и 14 seed-вещей
  → store.session = { userId: "user-demo", startedAt: now }
  → writeStore() → гардероб Анны
```

Демо-вход не сбрасывает изменения демо-профиля: удалённые ранее вещи не возвращаются, пока не нажать «Сбросить к демо».

### 5.7. Выход и смена пользователя

```
logout()
  → store.session = null
  → writeStore()
  → currentUser = null → <AuthScreen />
  → (в App) экран, выбранная вещь, модалки и подтверждения сбрасываются
```

После следующего входа `items` и `capsules` фильтруются по новому `session.userId`, поэтому данные предыдущего профиля не отображаются.

### 5.8. Добавление вещи

```
AddItemModal submit (новая вещь)
  → App.handleItemSubmit(form)
  → useWardrobe.addItem(form)
      → normalizeItemFields:
          colors = 1+ id палитры, возможно "custom"
          seasons = 1+ из четырёх сезонов
          imageDataUrl = form.imageDataUrl | null   // JPEG или PNG с прозрачностью
      → item.userId = session.userId
      → item.createdAt = now
      → store.items.push(item)
  → writeStore()
  → карточка появляется в гардеробе, панель «С чем носить» открывается автоматически
```

«Внесезон» в форме — это не отдельное значение, а выбор всех четырёх сезонов. Пустой массив цветов или сезонов форма не отправляет. Фото необязательно: без него `imageDataUrl: null`, и карточка показывает «Без фото». При загрузке `compressImageFile` сразу сжимает файл до 450 × 450 px: прозрачный PNG сохраняется как PNG, непрозрачное фото — как JPEG 0.78 на белой подложке. Автоудаления фона нет: для коллажа пользователь сам загружает уже вырезанное фото.

### 5.9. Капсулы

```
createCapsule(name)     → Capsule { id, userId, name, itemIds: [] }
                        → store.capsules.push(capsule)
                        → activeCapsuleByUser[userId] = capsule.id

toggleItemInCapsule()   → добавить/убрать один id в itemIds выбранной капсулы

setCapsuleItems()       → заменить itemIds целиком
                        → [...new Set(ids)] и только id вещей текущего пользователя

setActiveCapsule(id)    → проверить, что капсула принадлежит userId
                        → activeCapsuleByUser[userId] = id

deleteCapsule(id)       → удалить запись капсулы
                        → если она была активной: первая оставшаяся или null
                        → вещи не удаляются
```

Фильтр сезонов в капсуле работает по массивам: конкретный сезон — `getItemSeasons(item).includes(seasonId)`, «Внесезон» — `isAllSeasons(getItemSeasons(item))`. Сезонные вкладки образов проверяют `outfit.seasons.includes(tab.id)`, где `outfit.seasons` — пересечение сезонов всех вещей комплекта.

### 5.10. Удаление вещи (каскад)

```
removeItem(itemId)
  → items = items.filter(item => !(item.id === itemId && item.userId === userId))
  → capsules = capsules.map(c =>
      c.userId === userId
        ? { ...c, itemIds: c.itemIds.filter(id => id !== itemId) }
        : c)
  → writeStore()
```

Каскад выполняется вручную, потому что связи хранятся строками id, а не вложенными объектами. Так одна и та же вещь может входить в несколько капсул без дублирования данных.

### 5.11. Сброс к демо

```
resetToDemo()
  → resetUserToDemo(store, userId)
      → items: убрать вещи только этого userId, добавить createSeedItems(userId)
      → capsules: убрать только капсулы этого userId
      → activeCapsuleByUser[userId] = null
  → writeStore()
```

Данные других пользователей и их профили не меняются.

### 5.12. Перезагрузка страницы и перезапуск приложения

```
F5 / новый запуск
  → readStore()
      → JSON.parse(localStorage["wardrobe.v1"])
      → version вне 8–11 ? null : sanitize users/items/capsules
      → для версий 8–9: season → seasons, color → colors
      → session валиден, если session.userId есть в users
      → activeCapsuleByUser[userId] валиден, если капсула существует
  → store восстановлен
  → currentUser найден → сразу гардероб, без повторного входа
```

Сессия не имеет срока жизни: она хранится, пока пользователь не нажмёт «Выйти» или не очистит данные сайта. В приватном окне данные исчезают после закрытия окна — это ограничение браузера, а не приложения.

### 5.13. Редактирование вещи и загрузка фото

```
ItemCard: Pencil (stopPropagation)
  → App.handleOpenEditItem(item) → editingItemId, AddItemModal item={editingItem}
  → AddItemModal: предзаполнены name, category, colors, seasons, customColor, imageDataUrl
  → «Загрузить фото» / «Заменить фото»
      → <input type="file" accept="image/*">
      → compressImageFile(file)
          → FileReader → Image → canvas 450×450 (пропорции сохранены)
          → getImageData: есть ли alpha < 250?
              да  → toDataURL("image/png"); при длине > ~300 КБ уменьшить по стороне
              нет → белая подложка → toDataURL("image/jpeg", 0.78)
                     → пока строка длиннее 56 000 символов: качество снижается шагом 0.06 до 0.55
      → setImageDataUrl(dataUrl) → мгновенное превью на шахматном фоне
  → «Убрать фото» → imageDataUrl = null
  → submit
  → useWardrobe.updateItem(itemId, form)
      → находит вещь по id и userId
      → сохраняет id, userId, createdAt
      → перезаписывает name, category, colors, seasons, imageDataUrl
      → customColor добавляется или удаляется по colors.includes("custom")
      → store.items.map(item => item.id === itemId ? updated : item)
  → writeStore()
  → App закрывает модалку; если вещь была на доске, группа пересчитывается
    по новой категории; из конструктора экран остаётся конструктором
```

`updateItem` не трогает `Capsule.itemIds`: вещь остаётся в тех же капсулах, но с новыми полями. Поэтому капсулы, панель «С чем носить» и доска сразу видят новое название, цвета и фото. Автоудаления фона и `originalImageDataUrl` больше нет: форма просто сохраняет сжатое фото, а прозрачность PNG проходит без потерь.

### 5.14. Личный кабинет

```
App: клик по .topbar__user-badge
  → isProfileOpen = true → <ProfileModal user items capsules />
  → ProfileModal: name, gender, email, getProviderLabel(provider),
                  items.length, capsules.length,
                  items.filter(getItemImage).length,
                  getStorageUsage() → { chars, bytes: chars * 2 }
  → submit
  → useWardrobe.updateProfile({ name, gender })
      → validateProfile: 1–40 символов, gender ∈ {"woman","man"}
      → store.users.map(u => u.id === userId ? { ...u, name, gender } : u)
  → writeStore() → currentUser обновлён → бейдж и пол в шапке
```

Email, `provider`, `passwordHash` и `createdAt` из кабинета не меняются. `getStorageUsage` читает фактическую строку `wardrobe.v1` и оценивает объём в UTF-16 (длина × 2 байта); отдельный ключ для профиля не создаётся.

### 5.15. Конструктор образов

```
App state:
  lookbookLook = { top, layer, bottom, shoes, accessory }   // массивы id вещей
  lookbookPositions = { [itemId]: { x, y, width, scale, rotation } } // % от холста и градусы
  → «На доску» на ItemCard:
      если у вещи нет фото — открываем AddItemModal для загрузки, на холст не ставим
      slot = getLookbookSlot(item.category)
        tops / shirts_sweaters → top
        outerwear              → layer
        bottom                 → bottom
        shoes                  → shoes
        accessory              → accessory
      lookbookLook[slot] = [...lookbookLook[slot], item.id]; screen = "lookbook"; selectedId = null

  → «На доску» на карточке готового образа в «Капсуле»:
      CapsuleScreen уже собрал outfit через buildOutfitsWithCandidates
      → App.handleAddLookbookOutfit(outfit)
      → wornItems = slots foundation, mid, outer, bottom, shoes, accessory (только вещи с фото)
      → applyItemsToLookbook(createEmptyLookbookLook(), wornItems)
      (переносится только предложенный состав; foundation и mid обе могут попасть в группу top)
      lookbookPositions = {}

  → «На доску» в панели конструктора («Из капсулы»):
      buildOutfits(selectedCapsulePhotoItems, null, [], 1)[0]
      → handleApplyCapsule → applyItemsToLookbook(createEmptyLookbookLook(), outfitItems)
      → onPositionsChange({})

  → LookbookBoardScreen
      photoItems = items.filter(item => Boolean(getItemImage(item)))
      visibleLook = группы, где остались вещи с фото
      entries = getLookbookItems(visibleLook, items) — по одной записи на вещь
      analysis = analyzeLookbook(visibleLook, items)
      вещь на холсте: <img> без белой подложки; прозрачный PNG → drop-shadow, обычное фото → rounded-xl и мягкая тень
      pointerdown → dragRef { itemId, offsetX, offsetY, cardWidth, cardHeight }
      window pointermove → x/y в % от холста, clamp по границам
      мини-панель: scale ±0.1 (0.5–1.6), rotation ±15° и слайдер 0–359° (шаг 1°), remove; панель движется вместе с вещью
      transform inner: translate(0, 0) scale(scale) rotate(rotationdeg)
      «Очистить холст» → createEmptyLookbookLook(), positions = {}
```

`lookbookLook` и `lookbookPositions` живут только в состоянии `App` и не пишутся в `localStorage`: после F5 доска открывается пустой. В каждой группе хранится массив id, поэтому вручную можно добавить несколько вещей — например, шарф и шапку в «Аксессуары». Капсула не добирает остальные свои вещи: на доску попадает только предложенный состав готового образа. Если вещь удалена, она исчезает из массива; если отредактирована, доска читает новую версию по id и при смене категории переносит вещь в актуальную группу. Вещь без фото не отображается на холсте и не участвует в разборе стилиста; в левой панели у неё есть бейдж «Нужно фото» и кнопка, открывающая `AddItemModal` для загрузки снимка.

### 5.16. Локальный AI-анализ

```
analyzeLookbook(visibleLook, items)
  ├─ presentItems = getLookbookItems(visibleLook, items) — все вещи с фото из всех групп
  ├─ filledGroups = группы с непустым массивом id
  ├─ colorScore  = средняя совместимость всех пар (neutral 1, match 1, contrast 0.62)
  ├─ seasonScore = доля пар с общим сезоном
  ├─ completeness = (top + bottom + shoes) / 3 × 0.82
  │                 + 0.11 за непустую верхнюю одежду + 0.07 за аксессуар
  ├─ index = round((colorScore × 0.42 + seasonScore × 0.28 + completeness × 0.30) × 100)
  ├─ palette = уникальные цвета вещей (label, hex, tone), максимум 7
  ├─ seasons = getCommonSeasons(presentItems) или объединение сезонов
  ├─ missingSlots / missingRequired → текстовая рекомендация
  ├─ occasion = эвристика по названиям (кроссовки → прогулка, лоферы/слой → офис/ужин, лето → пикник)
  └─ без сети, API-ключей и случайности: одинаковый вход даёт одинаковый разбор
```

Палитра и температура берутся из `data/meta.js`; нейтральные цвета (белый, молочный, бежевый, серый, графит, чёрный, коричневый, шоколад, тауп, деним) не считаются ярким акцентом. Модуль только оценивает то, что пользователь собрал вручную; автоматического `suggestLookbook` в конструкторе нет.

### 5.17. Перетаскивание и композиция доски

```
DEFAULT_POSITIONS (LookbookBoardScreen.jsx)
  layer      x 3%    y 3.5%  width 36%  scale 1  rotation 0°
  top        x 34%   y 4%    width 31%  scale 1  rotation 0°
  accessory  x 74%   y 5%    width 20%  scale 1  rotation 0°
  bottom     x 6%    y 51.5% width 32%  scale 1  rotation 0°
  shoes      x 58%   y 53%   width 32%  scale 1  rotation 0°
```

Позиции вещей хранятся в процентах от ширины и высоты холста, поэтому композиция остаётся пропорциональной при любой ширине экрана. `positions` из `App` хранится по id вещи и содержит пользовательские `x/y`, `scale` (0.5–1.6) и `rotation`. Кнопки ↺ / ↻ меняют угол на 15°, а слайдер задаёт любое значение `0–359°` с шагом `1°`; кнопки накапливают угол без нормализации через 360°, поэтому CSS не проигрывает обратный полный оборот. Дополнительные вещи одной группы получают стартовое смещение по индексу в массиве, а дальше двигаются независимо. При `pointerdown` запоминаются смещение курсора внутри вещи и её размеры, при `pointermove` координаты пересчитываются от `getBoundingClientRect()` холста и ограничиваются так, чтобы вещь не выходила за край. Обновление идёт функциональным `setState`; `pointerup` и `pointercancel` снимают режим перетаскивания.

На самом холсте нет карточек, рамок и подписей. `imageHasTransparency` определяет стиль: прозрачный PNG получает `filter: drop-shadow(0 12px 20px rgba(22, 34, 56, 0.14))` по контуру, непрозрачное фото — `border-radius: 12px` и мягкую прямоугольную тень. Внутренний слой вещи получает `transform: translate(0, 0) scale(...) rotate(...)`, а мини-панель находится внутри этого слоя и получает обратный `scale`/`rotate`, поэтому остаётся ровной, но движется вместе с пунктирным контуром: `−` / `+` меняют масштаб, `↺` / `↻` — шаг 15°, слайдер — свободный угол, `×` снимает вещь. Панель видна при наведении или выделении; у верхнего края она показывается под вещью, у правого/левого — выравнивается по краю. Слои задаются CSS: обувь `z-index: 2`, низ `3`, верх `5`, верхняя одежда `6`, аксессуар `7`, выбранная — `40`, перетаскиваемая — `50`; поэтому куртка ложится поверх футболки, а аксессуар — поверх всего. CSS также задаёт `touch-action: none`, `user-select: none`, `cursor: grab` и более глубокую тень у `.is-dragging`. Кнопки «Выровнять сетку» нет; «Очистить холст» очищает все группы и сбрасывает сохранённые позиции/трансформации. На `≤960px` доска идёт первой, панель — под ней; на `≤560px` высота холста уменьшается до `450px`.

## 6. Валидация и инварианты

| Инвариант | Где обеспечен | Поведение при нарушении |
|---|---|---|
| Email уникален без учёта регистра | `useWardrobe.register` | Ошибка «Пользователь с таким email уже зарегистрирован» |
| Email валиден | `validateEmail` | «Введите корректный email» |
| Код из письма — ровно 4 цифры и совпадает | `validateCode`, `loginWithCode` | «Введите 4-значный код» / «Неверный код. Проверьте 4 цифры» |
| Код запрошен для того же email | `loginWithCode` | «Запросите новый код для этого email» |
| Профиль code / google / yandex может не иметь пароля | `passwordHash: null`, `sanitizeUser` | Профиль валиден; вход паролем невозможен |
| OAuth-провайдер только `google` / `yandex` | `loginWithProvider` | «Неизвестный провайдер» |
| Готовый OAuth-профиль принадлежит провайдеру | `loginWithProvider` | «Профиль провайдера не найден» |
| OAuth email валиден | `validateEmail` | «Введите корректный email» |
| OAuth email уже сохранён → сразу вход | `loginWithProvider` | Сессия переключается на существующий профиль |
| OAuth новый email → нужны имя и пол | `loginWithProvider` → `needsProfile` | Показывается шаг «Новый аккаунт» |
| Пароль 6–72 символа | `validateRegistration` | Ошибка под формой, регистрация не создаётся |
| Пол обязателен и только `woman` / `man` | `validateProfile`, `ToggleGroup` | «Выберите пол», форма не отправляется |
| `session.userId` существует | `readStore` | Сессия обнуляется, показывается вход |
| `item.userId` / `capsule.userId` существует | `sanitizeItem`, `sanitizeCapsule`, фильтры UI | Запись отбрасывается при чтении |
| Название вещи непустое | `AddItemModal` (проверка формы) | «Введите название вещи» |
| У вещи минимум один цвет | `AddItemModal` | «Выберите хотя бы один цвет» |
| У вещи минимум один сезон | `AddItemModal` | «Выберите хотя бы один сезон» |
| Свой цвет требует название | `AddItemModal` | «Введите название своего цвета» |
| Загружается только изображение | `compressImageFile` | «Выберите файл изображения» |
| Фото уменьшено и сжато | `compressImageFile` | Canvas ≤450×450: PNG с прозрачностью или JPEG 0.78 на белой подложке |
| Название капсулы уникально у пользователя | `CapsuleScreen.handleCreate` | «Капсула с таким названием уже есть» |
| В капсулу попадают только свои вещи | `CapsulePickerModal`, `setCapsuleItems` | Чужие/несуществующие id отбрасываются |
| Активная капсула принадлежит пользователю | `setActiveCapsule`, `readStore` | Ссылка игнорируется, берётся первая капсула |
| Имя и пол в кабинете валидны | `validateProfile`, `updateProfile` | Форма не сохраняется, показывается ошибка |
| У вещи всегда есть `imageDataUrl` (может быть `null`) | `addItem`, `updateItem`, `sanitizeItem` | При чтении непустая строка сохраняется, иначе `null`; старое `photo` переносится |

## 7. localStorage: ключи, лимиты, проверка

### 7.1. Ключи

| Ключ | Статус | Содержимое |
|---|---|---|
| `wardrobe.v1` | актуальный | Весь store версии 11: `session`, `users` (с `provider`), `items` (с `colors`/`seasons`/`imageDataUrl`), `capsules`, `activeCapsuleByUser` |
| `wardrobe.profile.v1` | устаревший | Профиль `woman` / `man` из v1.26; приложение его не читает и не изменяет |

### 7.2. Лимиты

- Типичный лимит `localStorage` — около **5 МБ на origin**; браузеры и режимы могут отличаться.
- `writeStore` предупреждает в консоли, если сериализованный store длиннее 4 000 000 символов.
- `getStorageUsage()` читает ключ и возвращает `{ chars, bytes: chars * 2 }`; личный кабинет показывает объём и полосу заполнения от ~5 МБ.
- JSON + base64-фото: `compressImageFile` уменьшает сторону до 450 px и сохраняет PNG при наличии прозрачности (при необходимости уменьшая его до ~300 КБ), иначе кодирует JPEG 0.78. Для десятков фотографий всё равно понадобится IndexedDB, но для демо-гардероба с десятком вещей запас достаточный.
- Ошибки записи (`QuotaExceededError`, запрет storage в приватном режиме) перехватываются и выводятся как `console.warn`; интерфейс продолжает работать в памяти до перезагрузки.

### 7.3. Как проверить

1. Открыть `http://127.0.0.1:5173/`, войти или зарегистрироваться.
2. DevTools → **Application → Storage → Local Storage → `http://127.0.0.1:5173`**.
3. Выбрать ключ `wardrobe.v1` и проверить поля `version: 11`, `session`, `users` (включая `provider` и `passwordHash`), `items` (включая `colors`, `seasons` и `imageDataUrl`), `capsules`, `activeCapsuleByUser`.
4. Добавить вещь/капсулу → значение обновляется сразу (React-эффект после изменения state). У старой вещи после миграции видны массивы `colors`/`seasons`, а `photo` уже перенесён в `imageDataUrl`.
5. F5 → сессия и данные на месте. Закрыть браузер и открыть снова (не приватное окно) → сессия и данные на месте.
6. «Выйти» → `session: null`, экран входа; снова войти паролем, кодом или через сохранённый OAuth-профиль → данные вернулись.
7. Вход по коду: после «Отправить код» в `localStorage` не появляется ни код, ни временный ключ; новый профиль получает `provider: "code"` и `passwordHash: null`.
8. OAuth: диалог открывается на «Выберите аккаунт», если у провайдера есть сохранённые профили; клик по строке сразу входит. «Использовать другой аккаунт» → существующий email входит без полей, новый email показывает имя и пол и создаёт профиль с введённым адресом, `provider: "google"` / `"yandex"` и `passwordHash: null`; после выхода профиль виден в списке аккаунтов.
9. Демо-вход → в `items` видны вещи с `userId: "user-demo"`, в гардеробе только они.
10. Загрузить фото → непрозрачный JPG даёт `data:image/jpeg;base64,...`, прозрачный PNG — `data:image/png;base64,...` с alpha = 0 в углах; на карточке фото вместо «Без фото». «Убрать фото» → `imageDataUrl: null`.
11. Личный кабинет → изменить имя и пол, сохранить: в `users` у текущего профиля новые `name` и `gender`, остальные профили не изменены. Объём в кабинете соответствует длине строки `wardrobe.v1` × 2.
12. Конструктор → нет запросов к внешним API; вещи без фото помечены «Нужно фото», автоматической сборки нет. В одной группе можно добавить несколько вещей: две пары обуви или шарф и шапку; счётчик показывает заполненные группы и общее число вещей. Капсула переносит только свой предложенный состав. Мини-панель меняет масштаб на `0.1`, поворот на `15°`, слайдером задаёт любой угол `0–359°`; × снимает вещь. Панель движется вместе с пунктирным контуром. На холсте нет текста, карточек и рамок; прозрачный PNG показывает drop-shadow, непрозрачное фото — `rounded-xl` и мягкую тень. Слои накладываются. Кнопки «Выровнять сетку» нет; «Очистить холст» очищает доску. После F5 `lookbookLook` и `lookbookPositions` пусты: в `localStorage` нет ключей конструктора.
13. Удалить ключ `wardrobe.v1` и перезагрузить страницу → создаётся начальный store (демо-профиль + 14 вещей, `session: null`).

### 7.4. Версия и совместимость

- `version` — корневое число, а не версия каждого объекта.
- Поддерживаются версии 8–11. Битый JSON, отсутствие `users`/`items`/`capsules` или версия вне диапазона возвращают `null`, и создаётся начальное состояние.
- При любом изменении схемы (новые обязательные поля, переименование категорий, другой seed) версию нужно поднимать до 12 и выше, иначе старый store будет прочитан как новый.
- Версии 8–10 мигрируются без потери данных: `sanitizeItem` вызывает `normalizeItemSeasons`/`normalizeItemColors`, разворачивает `season: "all"` в четыре сезона, превращает `color` в `colors: [color]` и `photo` в `imageDataUrl`.
- `sanitizeUser`, `sanitizeItem`, `sanitizeCapsule` дополнительно чистят типы (`String`, массивы, `imageDataUrl`, `provider`), допускают `passwordHash: null` для code / google / yandex и отбрасывают записи с неизвестным владельцем.

### 7.5. Безопасность

- Это **локальная демонстрация**, а не система аутентификации. `passwordHash` — FNV-1a с солью из email: детерминированный, быстрый и не криптостойкий. Он защищает лишь от случайного чтения пароля в DevTools.
- Код из письма — имитация: 4 цифры генерируются на клиенте и показываются в интерфейсе, письмо не отправляется, код не сохраняется. Google / Яндекс — тоже имитация: внешний сервис не вызывается, профиль создаётся локально с `passwordHash: null`.
- Любой скрипт на этом origin имеет доступ к `localStorage`; данные не шифруются.
- Для настоящих аккаунтов нужны сервер, HTTPS, криптостойкий KDF (Argon2/bcrypt/scrypt) и серверная сессия. Текущий слой специально изолирован в `lib/auth.js` и `lib/storage.js`, чтобы его можно было заменить API-клиентом.

## 8. Точки расширения

| Задача | Куда добавлять |
|---|---|
| Несколько фото и ручной кроп | расширить `imageDataUrl` до массива или добавить `imageGallery`, переиспользовать `compressImageFile`; карточке и доске нужен выбор главного фото |
| Сохранение прозрачности и новые форматы | `compressImageFile` уже проверяет alpha и сохраняет PNG; новые форматы добавлять в проверку `file.type` и fallback-кодирование |
| Новые группы доски | добавить группу в `LOOKBOOK_SLOTS`/`LOOKBOOK_SLOT_BY_CATEGORY` (`lib/lookbook.js`), затем позицию в `DEFAULT_POSITIONS` и вариант `z-index` в `LookbookBoardScreen.jsx` |
| Другая композиция флэтлея | изменить `DEFAULT_POSITIONS` в `LookbookBoardScreen.jsx` (`x/y/rotate/width` в процентах) или добавить пресеты доски |
| Другой алгоритм AI-анализа | `lib/stylist.js`: `analyzeLookbook` — чистая функция; веса индекса и текстовые правила собраны в одном модуле |
| Сохранение ручных образов | добавить сущность `looks` в store с `userId` и массивом id, поднять версию схемы и добавить миграцию |
| Серверная авторизация | заменить `register/login/requestEmailCode/loginWithCode/loginWithProvider/logout/updateProfile` в `useWardrobe` на API; store синхронизировать с сервером |
| Реальный OAuth / email-код | заменить имитацию в `AuthScreen` и `lib/auth.js` на провайдерские SDK/API; `provider` уже хранится в профиле |
| Синхронизация вкладок | добавить `window.addEventListener('storage', …)` и перечитывать store |
| Миграции схемы | поднять `STORAGE_VERSION` и добавить ветку миграции в `readStore` вместо полного сброса |
| Избранное и заметки | добавить массив в store, поле `userId` и каскад в `removeItem` |

## 9. Запуск и сборка

```bash
pnpm install
pnpm run dev      # http://127.0.0.1:5173/
pnpm run build    # dist/
pnpm run preview  # предпросмотр собранной версии
```

Альтернатива — двойной клик по `start.bat`. Подробности запуска — в [README.md](./README.md) и [AGENTS.md](./AGENTS.md). `three`, `public/models/` и WebGL-движок удалены, поэтому запросов к `.glb` больше нет. В `vite.config.js` стоит `chunkSizeWarningLimit: 600`: один SPA-чанк с React, Radix и иконками занимает около 500 КБ, и это нормальный размер для локального демо. Актуальная контрольная сборка v1.52: 2208 модулей, CSS 81.81 КБ (gzip 14.47 КБ), JS 501.52 КБ (gzip 158.27 КБ).
