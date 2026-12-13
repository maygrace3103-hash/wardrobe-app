import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COLOR_MAP,
  CUSTOM_COLOR_ID,
  SEASON_MAP,
} from '../data/meta.js';
import {
  createId,
  createInitialStore,
  DEMO_USER_ID,
  ensureDemoProfile,
  readStore,
  resetUserToDemo,
  writeStore,
} from '../lib/storage.js';
import {
  createEmailCode,
  hashPassword,
  normalizeEmail,
  PROVIDER_CODE,
  PROVIDER_EMAIL,
  PROVIDER_GOOGLE,
  PROVIDER_YANDEX,
  suggestNameFromEmail,
  validateCode,
  validateEmail,
  validateLogin,
  validateProfile,
  validateRegistration,
} from '../lib/auth.js';

// Один хук держит весь persisted-срез: сессию, пользователей, вещи и капсулы.
// Благодаря этому запись в localStorage всегда атомарна, а смена пользователя
// не оставляет «чужих» вещей в состоянии интерфейса.
function normalizeItemFields(form) {
  const colors = [...new Set(form.colors ?? [])].filter(
    (colorId) => colorId === CUSTOM_COLOR_ID || Boolean(COLOR_MAP[colorId]),
  );
  const seasons = [...new Set(form.seasons ?? [])].filter(
    (seasonId) => seasonId !== 'all' && Boolean(SEASON_MAP[seasonId]),
  );
  const customColor =
    colors.includes(CUSTOM_COLOR_ID) && form.customColor
      ? {
          name: form.customColor.name.trim(),
          hue: Number(form.customColor.hue) || 0,
          style: form.customColor.style,
        }
      : null;

  return {
    name: form.name.trim(),
    category: form.category,
    colors,
    seasons,
    imageDataUrl:
      typeof form.imageDataUrl === 'string' && form.imageDataUrl ? form.imageDataUrl : null,
    customColor,
  };
}

export function useWardrobe() {
  const [store, setStore] = useState(() => readStore() ?? createInitialStore());

  useEffect(() => {
    writeStore(store);
  }, [store]);

  const currentUser = useMemo(() => {
    if (!store.session) return null;
    return store.users.find((user) => user.id === store.session.userId) ?? null;
  }, [store.session, store.users]);

  const userId = currentUser?.id ?? null;

  const items = useMemo(
    () => (userId ? store.items.filter((item) => item.userId === userId) : []),
    [store.items, userId],
  );

  const capsules = useMemo(
    () => (userId ? store.capsules.filter((capsule) => capsule.userId === userId) : []),
    [store.capsules, userId],
  );

  const activeCapsuleId = userId ? (store.activeCapsuleByUser[userId] ?? null) : null;

  const activeCapsule = useMemo(
    () => capsules.find((capsule) => capsule.id === activeCapsuleId) ?? capsules[0] ?? null,
    [capsules, activeCapsuleId],
  );

  const capsuleItems = useMemo(() => {
    if (!activeCapsule) return [];
    return activeCapsule.itemIds
      .map((id) => items.find((item) => item.id === id))
      .filter(Boolean);
  }, [activeCapsule, items]);

  // ---------- Авторизация ----------

  const register = useCallback(
    (form) => {
      const validation = validateRegistration(form);
      if (!validation.ok) return validation;

      const email = normalizeEmail(form.email);
      if (store.users.some((user) => normalizeEmail(user.email) === email)) {
        return {
          ok: false,
          field: 'email',
          error: 'Пользователь с таким email уже зарегистрирован',
        };
      }

      const user = {
        id: createId('user'),
        name: form.name.trim(),
        email,
        passwordHash: hashPassword(email, form.password),
        provider: PROVIDER_EMAIL,
        gender: form.gender,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };

      setStore((current) => ({
        ...current,
        users: [...current.users, user],
        session: { userId: user.id, startedAt: new Date().toISOString() },
        activeCapsuleByUser: { ...current.activeCapsuleByUser, [user.id]: null },
      }));

      return { ok: true, user };
    },
    [store.users],
  );

  const login = useCallback(
    (form) => {
      const validation = validateLogin(form);
      if (!validation.ok) return validation;

      const email = normalizeEmail(form.email);
      const user = store.users.find((candidate) => normalizeEmail(candidate.email) === email);

      if (!user || user.passwordHash !== hashPassword(email, form.password)) {
        return { ok: false, field: 'password', error: 'Неверный email или пароль' };
      }

      setStore((current) => ({
        ...current,
        session: { userId: user.id, startedAt: new Date().toISOString() },
      }));

      return { ok: true, user };
    },
    [store.users],
  );

  const demoLogin = useCallback(() => {
    setStore((current) => {
      const withDemo = ensureDemoProfile(current);
      return {
        ...withDemo,
        session: { userId: DEMO_USER_ID, startedAt: new Date().toISOString() },
      };
    });

    return { ok: true, userId: DEMO_USER_ID };
  }, []);

  // Имитация отправки письма: код генерируется здесь, но никуда не уходит
  // и не сохраняется в localStorage. AuthScreen показывает его для проверки.
  const requestEmailCode = useCallback(
    (form) => {
      const validation = validateEmail(form?.email);
      if (!validation.ok) return validation;

      const email = normalizeEmail(form.email);
      const existing = store.users.find(
        (candidate) => normalizeEmail(candidate.email) === email,
      );

      return {
        ok: true,
        email,
        code: createEmailCode(),
        isNewUser: !existing,
        suggestedName: existing?.name ?? suggestNameFromEmail(email),
      };
    },
    [store.users],
  );

  const loginWithCode = useCallback(
    ({ email, expectedEmail, code, expectedCode, name, gender }) => {
      const emailValidation = validateEmail(email);
      if (!emailValidation.ok) return emailValidation;

      if (!expectedEmail || normalizeEmail(expectedEmail) !== normalizeEmail(email)) {
        return {
          ok: false,
          field: 'email',
          error: 'Запросите новый код для этого email',
        };
      }

      if (!expectedCode) {
        return { ok: false, field: 'code', error: 'Сначала запросите код' };
      }

      const codeValidation = validateCode(code);
      if (!codeValidation.ok) return codeValidation;

      if (String(code) !== String(expectedCode)) {
        return { ok: false, field: 'code', error: 'Неверный код. Проверьте 4 цифры' };
      }

      const normalizedEmail = normalizeEmail(email);
      const existing = store.users.find(
        (candidate) => normalizeEmail(candidate.email) === normalizedEmail,
      );

      if (existing) {
        setStore((current) => ({
          ...current,
          session: { userId: existing.id, startedAt: new Date().toISOString() },
        }));
        return { ok: true, user: existing, isNewUser: false };
      }

      const profile = validateProfile({ name, gender });
      if (!profile.ok) return profile;

      const user = {
        id: createId('user'),
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: null,
        provider: PROVIDER_CODE,
        gender,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };

      setStore((current) => ({
        ...current,
        users: [...current.users, user],
        session: { userId: user.id, startedAt: new Date().toISOString() },
        activeCapsuleByUser: { ...current.activeCapsuleByUser, [user.id]: null },
      }));

      return { ok: true, user, isNewUser: true };
    },
    [store.users],
  );

  // Имитация OAuth: готовый профиль, существующий email или новый аккаунт
  // с введёнными email, именем и полом.
  const loginWithProvider = useCallback(
    ({ provider, userId: providerUserId, email, name, gender }) => {
      if (provider !== PROVIDER_GOOGLE && provider !== PROVIDER_YANDEX) {
        return { ok: false, error: 'Неизвестный провайдер' };
      }

      if (providerUserId) {
        const existing = store.users.find(
          (candidate) => candidate.id === providerUserId && candidate.provider === provider,
        );

        if (!existing) {
          return { ok: false, error: 'Профиль провайдера не найден' };
        }

        setStore((current) => ({
          ...current,
          session: { userId: existing.id, startedAt: new Date().toISOString() },
        }));
        return { ok: true, user: existing, isNewUser: false };
      }

      const emailValidation = validateEmail(email);
      if (!emailValidation.ok) return emailValidation;

      const normalizedEmail = normalizeEmail(email);
      const existing = store.users.find(
        (candidate) => normalizeEmail(candidate.email) === normalizedEmail,
      );

      // Email уже сохранён в localStorage — входим без имени и пола.
      if (existing) {
        setStore((current) => ({
          ...current,
          session: { userId: existing.id, startedAt: new Date().toISOString() },
        }));
        return { ok: true, user: existing, isNewUser: false };
      }

      // Новый email: экран показывает имя и пол, профиль создаётся вторым шагом.
      if (!String(name ?? '').trim() || (gender !== 'woman' && gender !== 'man')) {
        return { ok: false, needsProfile: true, email: normalizedEmail };
      }

      const profile = validateProfile({ name, gender });
      if (!profile.ok) return profile;

      const user = {
        id: createId('user'),
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: null,
        provider,
        gender,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };

      setStore((current) => ({
        ...current,
        users: [...current.users, user],
        session: { userId: user.id, startedAt: new Date().toISOString() },
        activeCapsuleByUser: { ...current.activeCapsuleByUser, [user.id]: null },
      }));

      return { ok: true, user, isNewUser: true };
    },
    [store.users],
  );

  const logout = useCallback(() => {
    setStore((current) => ({ ...current, session: null }));
  }, []);

  // Личный кабинет: имя и пол меняются у текущего профиля. Пол виден в шапке,
  // поэтому изменение сразу обновляет currentUser.
  const updateProfile = useCallback(
    (form) => {
      if (!userId) return { ok: false, error: 'Профиль не найден' };

      const validation = validateProfile(form);
      if (!validation.ok) return validation;

      const name = form.name.trim();
      const gender = form.gender;

      setStore((current) => ({
        ...current,
        users: current.users.map((user) =>
          user.id === userId ? { ...user, name, gender } : user,
        ),
      }));

      return { ok: true };
    },
    [userId],
  );

  // ---------- Вещи ----------

  const addItem = useCallback(
    (form) => {
      if (!userId) return null;

      const fields = normalizeItemFields(form);
      const item = {
        id: createId('item'),
        userId,
        ...fields,
        createdAt: new Date().toISOString(),
      };

      if (!fields.customColor) delete item.customColor;

      setStore((current) => ({ ...current, items: [...current.items, item] }));
      return item;
    },
    [userId],
  );

  // Редактирование существующей вещи: меняются название, категория, сезоны,
  // цвета, свой цвет и фото. id, владелец и createdAt сохраняются, поэтому
  // вещь остаётся на месте в гардеробе и во всех капсулах.
  const updateItem = useCallback(
    (itemId, form) => {
      if (!userId) return null;

      const existing = store.items.find(
        (item) => item.id === itemId && item.userId === userId,
      );
      if (!existing) return null;

      const fields = normalizeItemFields(form);
      const updated = {
        id: existing.id,
        userId: existing.userId,
        name: fields.name,
        category: fields.category,
        colors: fields.colors,
        seasons: fields.seasons,
        imageDataUrl: fields.imageDataUrl,
        createdAt: existing.createdAt,
      };

      if (fields.customColor) updated.customColor = fields.customColor;

      setStore((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === itemId ? updated : item)),
      }));

      return updated;
    },
    [store.items, userId],
  );

  // Удаление вещи убирает её из гардероба и из всех капсул этого пользователя.
  const removeItem = useCallback(
    (itemId) => {
      if (!userId) return;

      setStore((current) => ({
        ...current,
        items: current.items.filter(
          (item) => !(item.id === itemId && item.userId === userId),
        ),
        capsules: current.capsules.map((capsule) =>
          capsule.userId === userId
            ? { ...capsule, itemIds: capsule.itemIds.filter((id) => id !== itemId) }
            : capsule,
        ),
      }));
    },
    [userId],
  );

  // ---------- Капсулы ----------

  const toggleItemInCapsule = useCallback(
    (itemId, capsuleId) => {
      if (!userId) return;

      setStore((current) => ({
        ...current,
        capsules: current.capsules.map((capsule) => {
          if (capsule.id !== capsuleId || capsule.userId !== userId) return capsule;

          const hasItem = capsule.itemIds.includes(itemId);
          return {
            ...capsule,
            itemIds: hasItem
              ? capsule.itemIds.filter((id) => id !== itemId)
              : [...capsule.itemIds, itemId],
          };
        }),
      }));
    },
    [userId],
  );

  // Полная замена состава капсулы — используется модальным выбором вещей.
  const setCapsuleItems = useCallback(
    (capsuleId, itemIds) => {
      if (!userId) return;

      const userItemIds = new Set(
        store.items.filter((item) => item.userId === userId).map((item) => item.id),
      );

      setStore((current) => ({
        ...current,
        capsules: current.capsules.map((capsule) =>
          capsule.id === capsuleId && capsule.userId === userId
            ? {
                ...capsule,
                itemIds: [...new Set(itemIds)].filter((id) => userItemIds.has(id)),
              }
            : capsule,
        ),
      }));
    },
    [store.items, userId],
  );

  const setActiveCapsule = useCallback(
    (capsuleId) => {
      if (!userId) return;

      setStore((current) => {
        const belongsToUser = current.capsules.some(
          (capsule) => capsule.id === capsuleId && capsule.userId === userId,
        );
        if (!belongsToUser) return current;

        return {
          ...current,
          activeCapsuleByUser: { ...current.activeCapsuleByUser, [userId]: capsuleId },
        };
      });
    },
    [userId],
  );

  const createCapsule = useCallback(
    (name) => {
      if (!userId) return null;

      const capsule = {
        id: createId('capsule'),
        userId,
        name: name.trim(),
        itemIds: [],
      };

      setStore((current) => ({
        ...current,
        capsules: [...current.capsules, capsule],
        activeCapsuleByUser: { ...current.activeCapsuleByUser, [userId]: capsule.id },
      }));

      return capsule;
    },
    [userId],
  );

  const deleteCapsule = useCallback(
    (capsuleId) => {
      if (!userId) return;

      setStore((current) => {
        if (
          !current.capsules.some(
            (capsule) => capsule.id === capsuleId && capsule.userId === userId,
          )
        ) {
          return current;
        }

        const capsules = current.capsules.filter(
          (capsule) => !(capsule.id === capsuleId && capsule.userId === userId),
        );
        const nextActive =
          current.activeCapsuleByUser[userId] === capsuleId
            ? (capsules.find((capsule) => capsule.userId === userId)?.id ?? null)
            : current.activeCapsuleByUser[userId];

        return {
          ...current,
          capsules,
          activeCapsuleByUser: { ...current.activeCapsuleByUser, [userId]: nextActive },
        };
      });
    },
    [userId],
  );

  // Сброс к демо касается только текущего пользователя.
  const resetToDemo = useCallback(() => {
    if (!userId) return;
    setStore((current) => resetUserToDemo(current, userId));
  }, [userId]);

  // Готовые OAuth-профили для компактного выбора на экране входа.
  const providerProfiles = useMemo(
    () =>
      store.users
        .filter(
          (user) => user.provider === PROVIDER_GOOGLE || user.provider === PROVIDER_YANDEX,
        )
        .sort((left, right) => left.name.localeCompare(right.name, 'ru')),
    [store.users],
  );

  return {
    currentUser,
    items,
    capsules,
    activeCapsuleId,
    activeCapsule,
    capsuleItems,
    providerProfiles,
    register,
    login,
    requestEmailCode,
    loginWithCode,
    loginWithProvider,
    demoLogin,
    logout,
    updateProfile,
    addItem,
    updateItem,
    removeItem,
    toggleItemInCapsule,
    setCapsuleItems,
    setActiveCapsule,
    createCapsule,
    deleteCapsule,
    resetToDemo,
  };
}
