import { describe, expect, it } from 'vitest';

import {
  getGenderLabel,
  getProviderLabel,
  isValidEmail,
  normalizeEmail,
  validateLogin,
  validateNewPassword,
  validateProfile,
  validateRegistration,
} from './auth.js';

const validProfile = {
  name: 'Анна',
  email: 'anna@example.com',
  password: 'secret1',
  gender: 'woman',
};

describe('auth: нормализация и подписи', () => {
  it('нормализует email и возвращает человекочитаемые подписи', () => {
    expect(normalizeEmail('  Anna@Example.COM  ')).toBe('anna@example.com');
    expect(normalizeEmail(null)).toBe('');

    expect(getGenderLabel('woman')).toBe('Женщина');
    expect(getGenderLabel('man')).toBe('Мужчина');
    expect(getGenderLabel(null)).toBe('Не указан');

    expect(getProviderLabel('anonymous')).toBe('Демо-доступ');
    expect(getProviderLabel('email')).toBe('Email и пароль');
    expect(getProviderLabel(undefined)).toBe('Email и пароль');
  });

  it('проверяет email на формат и длину', () => {
    expect(isValidEmail('anna@example.com')).toBe(true);
    expect(isValidEmail('  ANNA@EXAMPLE.COM ')).toBe(true);
    expect(isValidEmail('anna@example')).toBe(false);
    expect(isValidEmail('anna.example.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail(`${'a'.repeat(110)}@example.com`)).toBe(false);
  });
});

describe('auth: профиль и регистрация', () => {
  it('не пропускает пустое имя, слишком длинное имя и отсутствие пола', () => {
    expect(validateProfile({ name: '   ', gender: 'woman' })).toEqual({
      ok: false,
      field: 'name',
      error: 'Введите имя',
    });

    expect(
      validateProfile({ name: 'Я'.repeat(41), gender: 'woman' }),
    ).toEqual({
      ok: false,
      field: 'name',
      error: 'Имя короче 40 символов',
    });

    expect(validateProfile({ name: 'Анна', gender: null })).toEqual({
      ok: false,
      field: 'gender',
      error: 'Выберите пол',
    });

    expect(validateProfile({ name: '  Анна  ', gender: 'woman' })).toEqual({
      ok: true,
    });
  });

  it('проверяет границы пароля регистрации 5/6/72/73 символа', () => {
    expect(
      validateRegistration({ ...validProfile, password: 'x'.repeat(5) }),
    ).toEqual({
      ok: false,
      field: 'password',
      error: 'Пароль — не короче 6 символов',
    });

    expect(
      validateRegistration({ ...validProfile, password: 'x'.repeat(6) }),
    ).toEqual({ ok: true });

    expect(
      validateRegistration({ ...validProfile, password: 'x'.repeat(72) }),
    ).toEqual({ ok: true });

    expect(
      validateRegistration({ ...validProfile, password: 'x'.repeat(73) }),
    ).toEqual({
      ok: false,
      field: 'password',
      error: 'Пароль длиннее 72 символов',
    });
  });

  it('останавливается на первой ошибке регистрации с правильным полем', () => {
    expect(
      validateRegistration({
        name: '',
        email: 'bad',
        password: '123',
        gender: null,
      }),
    ).toMatchObject({ ok: false, field: 'name' });

    expect(
      validateRegistration({
        ...validProfile,
        email: 'bad',
      }),
    ).toMatchObject({ ok: false, field: 'email' });

    expect(
      validateRegistration({
        ...validProfile,
        gender: null,
      }),
    ).toMatchObject({ ok: false, field: 'gender' });
  });
});

describe('auth: вход и смена пароля', () => {
  it('проверяет email и непустой пароль при входе', () => {
    expect(validateLogin({ email: 'bad', password: 'secret' })).toEqual({
      ok: false,
      field: 'email',
      error: 'Введите корректный email',
    });

    expect(
      validateLogin({ email: 'anna@example.com', password: '' }),
    ).toEqual({
      ok: false,
      field: 'password',
      error: 'Введите пароль',
    });

    expect(
      validateLogin({ email: 'anna@example.com', password: 'a' }),
    ).toEqual({ ok: true });
  });

  it('требует совпадения и длины нового пароля', () => {
    expect(
      validateNewPassword({ password: '12345', confirmation: '12345' }),
    ).toEqual({
      ok: false,
      field: 'password',
      error: 'Пароль — не короче 6 символов',
    });

    expect(
      validateNewPassword({ password: 'secret1', confirmation: 'secret2' }),
    ).toEqual({
      ok: false,
      field: 'confirmation',
      error: 'Пароли не совпадают',
    });

    expect(
      validateNewPassword({ password: 'secret1', confirmation: 'secret1' }),
    ).toEqual({ ok: true });
  });
});
