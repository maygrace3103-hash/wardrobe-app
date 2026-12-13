// Общие правила авторизации и профиля.
//
// Настоящую проверку пароля, сессию, письма подтверждения и восстановление
// пароля выполняет Supabase Auth. Здесь остаются только UI-справочники и
// клиентская валидация, чтобы формы не отправляли заведомо пустые значения.

export const GENDERS = [
  { id: 'woman', label: 'Женщина' },
  { id: 'man', label: 'Мужчина' },
];

export const GENDER_MAP = Object.fromEntries(
  GENDERS.map((gender) => [gender.id, gender]),
);

// provider в профиле: обычный email-аккаунт или анонимный демо-аккаунт Supabase.
export const PROVIDER_EMAIL = 'email';
export const PROVIDER_ANONYMOUS = 'anonymous';

export function getProviderLabel(providerId) {
  return providerId === PROVIDER_ANONYMOUS ? 'Демо-доступ' : 'Email и пароль';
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
  return (
    normalized.length > 0 &&
    normalized.length <= 120 &&
    EMAIL_PATTERN.test(normalized)
  );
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

function validatePasswordValue(password) {
  const rawPassword = String(password ?? '');

  if (rawPassword.length < 6) {
    return { ok: false, field: 'password', error: 'Пароль — не короче 6 символов' };
  }

  if (rawPassword.length > 72) {
    return { ok: false, field: 'password', error: 'Пароль длиннее 72 символов' };
  }

  return { ok: true };
}

export function validateRegistration({ name, email, password, gender }) {
  const profile = validateProfile({ name, gender });
  if (!profile.ok) return profile;

  const emailValidation = validateEmail(email);
  if (!emailValidation.ok) return emailValidation;

  return validatePasswordValue(password);
}

export function validateLogin({ email, password }) {
  const emailValidation = validateEmail(email);
  if (!emailValidation.ok) return emailValidation;

  if (!String(password ?? '')) {
    return { ok: false, field: 'password', error: 'Введите пароль' };
  }

  return { ok: true };
}

export function validateNewPassword({ password, confirmation }) {
  const passwordValidation = validatePasswordValue(password);
  if (!passwordValidation.ok) return passwordValidation;

  if (String(password) !== String(confirmation ?? '')) {
    return {
      ok: false,
      field: 'confirmation',
      error: 'Пароли не совпадают',
    };
  }

  return { ok: true };
}
