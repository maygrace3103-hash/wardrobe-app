// Хранилище приложения в localStorage.
//
// Один ключ `wardrobe.v1` держит весь срез состояния: пользователей, сессию,
// вещи и капсулы. Так запись всегда атомарна: сессия и гардероб не могут
// разъехаться между двумя ключами.
//
// Версия 11: у вещи сжатое фото лежит в imageDataUrl (старое photo читается
// как fallback и переносится в imageDataUrl при чтении). У пользователя —
// provider, passwordHash может быть null; у вещи — массивы colors и seasons.
// Записи версий 8–10 автоматически преобразуются при чтении.

import { normalizeItemColors, normalizeItemSeasons } from '../data/meta.js';
import { SEED_ITEMS } from '../data/seed.js';
import {
  AUTH_PROVIDER_MAP,
  hashPassword,
  normalizeEmail,
  PROVIDER_EMAIL,
} from './auth.js';

export const STORAGE_KEY = 'wardrobe.v1';
export const STORAGE_VERSION = 11;
const SUPPORTED_STORAGE_VERSIONS = new Set([8, 9, 10, 11]);

export const DEMO_USER_ID = 'user-demo';
export const DEMO_USER_EMAIL = 'demo@wardrobe.app';
export const DEMO_USER_PASSWORD = 'demo1234';

// Ограничение localStorage в браузерах — обычно около 5 МБ на origin.
// Предупреждаем заранее, чтобы не ловить QuotaExceededError молча.
const STORAGE_WARN_BYTES = 4_000_000;

export function createId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

// Демо-вещи копируются на конкретного пользователя, чтобы одинаковые
// демо-наборы разных аккаунтов не пересекались по id.
export function createSeedItems(userId) {
  return SEED_ITEMS.map((item, index) => ({
    ...item,
    id: `${userId}-seed-${index + 1}`,
    userId,
    colors: [...item.colors],
    seasons: [...item.seasons],
    imageDataUrl: null,
  }));
}

export function createDemoUser() {
  return {
    id: DEMO_USER_ID,
    name: 'Анна',
    email: DEMO_USER_EMAIL,
    passwordHash: hashPassword(DEMO_USER_EMAIL, DEMO_USER_PASSWORD),
    provider: PROVIDER_EMAIL,
    gender: 'woman',
    isDemo: true,
    createdAt: '2026-01-10T09:00:00.000Z',
  };
}

export function createInitialStore() {
  return {
    version: STORAGE_VERSION,
    session: null,
    users: [createDemoUser()],
    items: createSeedItems(DEMO_USER_ID),
    capsules: [],
    activeCapsuleByUser: { [DEMO_USER_ID]: null },
  };
}

// Демо-профиль создаётся при первом запуске, но если данные пользователя
// когда-то были потеряны — быстрый вход восстановит его из seed.
export function ensureDemoProfile(store) {
  if (store.users.some((user) => user.id === DEMO_USER_ID)) return store;

  return {
    ...store,
    users: [...store.users, createDemoUser()],
    items: [...store.items, ...createSeedItems(DEMO_USER_ID)],
    activeCapsuleByUser: { ...store.activeCapsuleByUser, [DEMO_USER_ID]: null },
  };
}

// «Сбросить к демо» возвращает текущему пользователю 14 стартовых вещей
// и очищает его капсулы. Данные других пользователей не затрагиваются.
export function resetUserToDemo(store, userId) {
  return {
    ...store,
    items: [
      ...store.items.filter((item) => item.userId !== userId),
      ...createSeedItems(userId),
    ],
    capsules: store.capsules.filter((capsule) => capsule.userId !== userId),
    activeCapsuleByUser: { ...store.activeCapsuleByUser, [userId]: null },
  };
}

function sanitizeUser(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.id || !raw.email) return null;

  const provider = AUTH_PROVIDER_MAP[raw.provider] ? raw.provider : PROVIDER_EMAIL;
  const passwordHash =
    typeof raw.passwordHash === 'string' && raw.passwordHash ? raw.passwordHash : null;

  // Профилю, созданному по паролю, нужен хеш; code/google/yandex — без пароля.
  if (provider === PROVIDER_EMAIL && !passwordHash) return null;

  return {
    id: String(raw.id),
    name: String(raw.name ?? 'Без имени'),
    email: normalizeEmail(raw.email),
    passwordHash,
    provider,
    gender: raw.gender === 'man' ? 'man' : 'woman',
    isDemo: Boolean(raw.isDemo),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

function sanitizeItem(raw, userIds) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.id || !raw.userId || !userIds.has(String(raw.userId))) return null;

  const customColor =
    raw.customColor && typeof raw.customColor === 'object' && raw.customColor.name
      ? {
          name: String(raw.customColor.name),
          ...(Number.isFinite(raw.customColor.hue)
            ? { hue: Number(raw.customColor.hue) }
            : {}),
          ...(raw.customColor.style ? { style: String(raw.customColor.style) } : {}),
        }
      : null;
  const colors = normalizeItemColors({ ...raw, customColor });
  const seasons = normalizeItemSeasons(raw);

  return {
    id: String(raw.id),
    userId: String(raw.userId),
    name: String(raw.name ?? ''),
    category: String(raw.category ?? 'tops'),
    colors,
    seasons,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    // Сжатое фото вещи: data-URL JPEG из compressImageFile. Старое поле photo
    // из версий 8–10 переносим сюда, чтобы интерфейс читал один источник.
    imageDataUrl:
      typeof raw.imageDataUrl === 'string' && raw.imageDataUrl
        ? raw.imageDataUrl
        : typeof raw.photo === 'string' && raw.photo
          ? raw.photo
          : null,
    ...(customColor && colors.includes('custom') ? { customColor } : {}),
  };
}

function sanitizeCapsule(raw, userIds) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.id || !raw.userId || !userIds.has(String(raw.userId))) return null;

  return {
    id: String(raw.id),
    userId: String(raw.userId),
    name: String(raw.name ?? 'Капсула'),
    itemIds: Array.isArray(raw.itemIds) ? raw.itemIds.map(String) : [],
  };
}

export function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || !SUPPORTED_STORAGE_VERSIONS.has(parsed.version)) return null;
    if (!Array.isArray(parsed.users) || !Array.isArray(parsed.items)) return null;
    if (!Array.isArray(parsed.capsules)) return null;

    const users = parsed.users.map(sanitizeUser).filter(Boolean);
    if (users.length === 0) return null;

    const userIds = new Set(users.map((user) => user.id));
    const items = parsed.items.map((item) => sanitizeItem(item, userIds)).filter(Boolean);
    const capsules = parsed.capsules
      .map((capsule) => sanitizeCapsule(capsule, userIds))
      .filter(Boolean);

    const session =
      parsed.session && userIds.has(String(parsed.session.userId))
        ? {
            userId: String(parsed.session.userId),
            startedAt: String(parsed.session.startedAt ?? new Date().toISOString()),
          }
        : null;

    const activeCapsuleByUser = {};
    users.forEach((user) => {
      const userCapsules = capsules.filter((capsule) => capsule.userId === user.id);
      const storedId = parsed.activeCapsuleByUser?.[user.id];
      activeCapsuleByUser[user.id] = userCapsules.some((capsule) => capsule.id === storedId)
        ? storedId
        : (userCapsules[0]?.id ?? null);
    });

    return {
      version: STORAGE_VERSION,
      session,
      users,
      items,
      capsules,
      activeCapsuleByUser,
    };
  } catch (error) {
    console.warn('Не удалось прочитать сохранённые данные:', error);
    return null;
  }
}

export function writeStore(store) {
  try {
    const serialized = JSON.stringify(store);
    if (serialized.length > STORAGE_WARN_BYTES) {
      console.warn(
        'Данные близки к лимиту localStorage (~5 МБ). Удалите крупные фотографии вещей.',
      );
    }
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch (error) {
    console.warn('Не удалось сохранить данные в localStorage:', error);
  }
}

// Занятый объём ключа wardrobe.v1. localStorage в браузерах считает UTF-16,
// поэтому одна кодовая единица строки — примерно два байта.
export function getStorageUsage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? '';
    return { chars: raw.length, bytes: raw.length * 2 };
  } catch (error) {
    console.warn('Не удалось измерить объём localStorage:', error);
    return { chars: 0, bytes: 0 };
  }
}
