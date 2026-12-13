// Локальная «авторизация» демо-приложения: без бэкенда и без настоящей
// криптографии. Пароль хранится только в виде необратимого хеша FNV-1a —
// это защита от случайного чтения пароля в DevTools, а не реальная
// безопасность. Для продакшена понадобился бы сервер и полноценный KDF.

export const GENDERS = [
  { id: 'woman', label: 'Женщина' },
  { id: 'man', label: 'Мужчина' },
];

export const GENDER_MAP = Object.fromEntries(GENDERS.map((gender) => [gender.id, gender]));

// Провайдер — способ, которым создан локальный профиль.
export const AUTH_PROVIDERS = [
  { id: 'email', label: 'Email и пароль' },
  { id: 'code', label: 'Код из письма' },
  { id: 'google', label: 'Google' },
  { id: 'yandex', label: 'Яндекс' },
];

export const AUTH_PROVIDER_MAP = Object.fromEntries(
  AUTH_PROVIDERS.map((provider) => [provider.id, provider]),
);

export const PROVIDER_EMAIL = 'email';
export const PROVIDER_CODE = 'code';
export const PROVIDER_GOOGLE = 'google';
export const PROVIDER_YANDEX = 'yandex';

export function getProviderLabel(providerId) {
  return AUTH_PROVIDER_MAP[providerId]?.label ?? 'Email и пароль';
}

export function getGenderLabel(genderId) {
  return GENDER_MAP[genderId]?.label ?? 'Не указан';
}

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  const normalized = normalizeEmail(value);
  return normalized.length > 0 && normalized.length <= 120 && EMAIL_PATTERN.test(normalized);
}

// Предлагаемое имя для нового профиля по коду: «maria.k» → «Maria K».
export function suggestNameFromEmail(email) {
  const localPart = normalizeEmail(email).split('@')[0] ?? '';
  const cleaned = localPart.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'Гость';

  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 40);
}

// Имитация письма: 4-значный код от 1000 до 9999.
export function createEmailCode() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return String(1000 + (values[0] % 9000));
  }

  return String(1000 + Math.floor(Math.random() * 9000));
}

function hashPass(input) {
  let hash = 0x811c9dc5;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash.toString(16).padStart(8, '0');
}

// Детерминированный хеш от email + пароля. Одинаковый email и пароль всегда
// дают одинаковый результат, поэтому вход можно проверять без сервера.
export function hashPassword(email, password) {
  const input = `${normalizeEmail(email)}::${String(password ?? '')}`;
  const first = hashPass(input);
  const second = hashPass(`${first}:${input}:wardrobe`);
  return `fnv1a-${first}${second}`;
}

export function validateProfile({ name, gender }) {
  const trimmedName = String(name ?? '').trim();

  if (!trimmedName) {
    return { ok: false, field: 'name', error: 'Введите имя' };
  }

  if (trimmedName.length > 40) {
    return { ok: false, field: 'name', error: 'Имя короче 40 символов' };
  }

  if (gender !== 'woman' && gender !== 'man') {
    return { ok: false, field: 'gender', error: 'Выберите пол' };
  }

  return { ok: true };
}

export function validateEmail(email) {
  if (!isValidEmail(email)) {
    return { ok: false, field: 'email', error: 'Введите корректный email' };
  }

  return { ok: true };
}

export function validateCode(code) {
  if (!/^\d{4}$/.test(String(code ?? ''))) {
    return { ok: false, field: 'code', error: 'Введите 4-значный код' };
  }

  return { ok: true };
}

export function validateRegistration({ name, email, password, gender }) {
  const profile = validateProfile({ name, gender });
  if (!profile.ok) return profile;

  const emailValidation = validateEmail(email);
  if (!emailValidation.ok) return emailValidation;

  const rawPassword = String(password ?? '');

  if (rawPassword.length < 6) {
    return { ok: false, field: 'password', error: 'Пароль — не короче 6 символов' };
  }

  if (rawPassword.length > 72) {
    return { ok: false, field: 'password', error: 'Пароль длиннее 72 символов' };
  }

  return { ok: true };
}

export function validateLogin({ email, password }) {
  const emailValidation = validateEmail(email);
  if (!emailValidation.ok) return emailValidation;

  if (!String(password ?? '')) {
    return { ok: false, field: 'password', error: 'Введите пароль' };
  }

  return { ok: true };
}
