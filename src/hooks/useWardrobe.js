import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COLOR_MAP,
  CUSTOM_COLOR_ID,
  SEASON_MAP,
} from '../data/meta.js';
import { supabase } from '../lib/supabase.js';
import {
  createSignedUrl,
  deleteAllUserCapsules,
  deleteAllUserItems,
  deleteCapsuleItem,
  deleteCapsuleRow,
  deleteItemRow,
  humanizeSupabaseError,
  insertCapsule,
  insertCapsuleItem,
  insertItemRow,
  loadCapsules,
  loadItems,
  loadWardrobeData,
  mapItemRow,
  removeItemPhoto,
  removeItemPhotos,
  replaceCapsuleItems,
  saveActiveCapsule,
  seedDemoItems,
  updateItemRow,
  updateProfileRow,
  uploadItemPhoto,
} from '../lib/wardrobeApi.js';
import {
  normalizeEmail,
  PROVIDER_ANONYMOUS,
  PROVIDER_EMAIL,
  validateEmail,
  validateLogin,
  validateNewPassword,
  validateProfile,
  validateRegistration,
} from '../lib/auth.js';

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
    name: String(form.name ?? '').trim(),
    category: form.category,
    colors,
    seasons,
    customColor,
    imageDataUrl:
      typeof form.imageDataUrl === 'string' && form.imageDataUrl
        ? form.imageDataUrl
        : null,
    removeImage: Boolean(form.removeImage),
  };
}

function validationError(message, field = null) {
  return { ok: false, field, error: message };
}

function clearAuthRedirectParams() {
  if (typeof window === 'undefined') return;
  window.history.replaceState({}, document.title, window.location.pathname);
}

function getAuthRedirectUrl() {
  if (typeof window === 'undefined') return undefined;
  const baseUrl = import.meta.env.BASE_URL || '/';
  return new URL(baseUrl, window.location.origin).toString();
}

export function useWardrobe() {
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [items, setItems] = useState([]);
  const [capsules, setCapsules] = useState([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(() => {
    if (typeof window === 'undefined') return false;
    const source = `${window.location.search}${window.location.hash}`;
    return /[?#&]type=recovery(?:&|$)/.test(source);
  });
  const [notice, setNotice] = useState(null);

  const loadSeq = useRef(0);
  const lastAuthUserId = useRef(null);
  const noticeTimer = useRef(null);

  // При смене пользователя старые профиль/вещи/капсулы не должны оставаться
  // в памяти даже на время загрузки нового гардероба.
  const clearWardrobeState = useCallback(() => {
    loadSeq.current += 1;
    setProfile(null);
    setItems([]);
    setCapsules([]);
    setLoadError('');
    setIsDataLoading(false);
    setNotice(null);
  }, []);

  const pushNotice = useCallback((text, type = 'success') => {
    setNotice({ text, type, id: Date.now() });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4200);
  }, []);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const loadWardrobe = useCallback(async (user) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    setIsDataLoading(true);
    setLoadError('');

    try {
      const data = await loadWardrobeData(user);
      if (loadSeq.current !== seq) return;

      setProfile(data.profile);
      setItems(data.items);
      setCapsules(data.capsules);
    } catch (error) {
      if (loadSeq.current !== seq) return;
      console.warn('Не удалось загрузить гардероб из Supabase:', error);
      setLoadError(humanizeSupabaseError(error));
    } finally {
      if (loadSeq.current === seq) setIsDataLoading(false);
    }
  }, []);

  // Единственная подписка на Supabase Auth: она же держит сессию после F5,
  // потому что клиент создан с persistSession: true.
  useEffect(() => {
    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        clearWardrobeState();
        lastAuthUserId.current = session?.user?.id ?? null;
        setPasswordRecovery(true);
        setAuthUser(session?.user ?? null);
        setIsAuthLoading(false);
        return;
      }

      if (event === 'SIGNED_OUT') {
        clearWardrobeState();
        lastAuthUserId.current = null;
        setPasswordRecovery(false);
        setAuthUser(null);
        setIsAuthLoading(false);
        return;
      }

      if (session?.user) {
        if (lastAuthUserId.current !== session.user.id) {
          clearWardrobeState();
          lastAuthUserId.current = session.user.id;
        }

        setAuthUser(session.user);
        setIsAuthLoading(false);

        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
          loadWardrobe(session.user);
        }
        return;
      }

      if (lastAuthUserId.current) clearWardrobeState();
      lastAuthUserId.current = null;
      setPasswordRecovery(false);
      setAuthUser(null);
      setIsAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [clearWardrobeState, loadWardrobe]);

  const reload = useCallback(() => {
    if (authUser) loadWardrobe(authUser);
  }, [authUser, loadWardrobe]);

  const currentUser = useMemo(() => profile, [profile]);

  const activeCapsuleId = profile?.activeCapsuleId ?? null;

  const activeCapsule = useMemo(
    () =>
      capsules.find((capsule) => capsule.id === activeCapsuleId) ??
      capsules[0] ??
      null,
    [capsules, activeCapsuleId],
  );

  const capsuleItems = useMemo(() => {
    if (!activeCapsule) return [];
    return activeCapsule.itemIds
      .map((id) => items.find((item) => item.id === id))
      .filter(Boolean);
  }, [activeCapsule, items]);

  // ---------- Авторизация ----------

  const login = useCallback(async (form) => {
    const validation = validateLogin(form);
    if (!validation.ok) return validation;

    const { error } = await supabase.auth.signInWithPassword({
      email: normalizeEmail(form.email),
      password: form.password,
    });

    if (error) {
      return validationError(
        humanizeSupabaseError(error),
        /email/i.test(error.message) ? 'email' : 'password',
      );
    }

    return { ok: true };
  }, []);

  const register = useCallback(async (form) => {
    const validation = validateRegistration(form);
    if (!validation.ok) return validation;

    const email = normalizeEmail(form.email);

    const { data, error } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        data: {
          name: form.name.trim(),
          gender: form.gender,
        },
        emailRedirectTo: getAuthRedirectUrl(),
      },
    });

    if (error) {
      return validationError(
        humanizeSupabaseError(error),
        /email|registered/i.test(error.message) ? 'email' : 'password',
      );
    }

    // Supabase не раскрывает существование аккаунта и возвращает пользователя
    // с пустым списком identities.
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
      return validationError(
        'Пользователь с таким email уже зарегистрирован',
        'email',
      );
    }

    if (!data.session) {
      return {
        ok: true,
        needsConfirmation: true,
        email,
      };
    }

    return { ok: true };
  }, []);

  const resetPassword = useCallback(async (form) => {
    const validation = validateEmail(form?.email);
    if (!validation.ok) return validation;

    const { error } = await supabase.auth.resetPasswordForEmail(
      normalizeEmail(form.email),
      { redirectTo: getAuthRedirectUrl() },
    );

    if (error) {
      return validationError(
        humanizeSupabaseError(error),
        /email/i.test(error.message) ? 'email' : null,
      );
    }

    return { ok: true };
  }, []);

  const updatePassword = useCallback(
    async (form) => {
      const validation = validateNewPassword(form);
      if (!validation.ok) return validation;

      const { data: updateData, error } = await supabase.auth.updateUser({
        password: form.password,
      });

      if (error) {
        return validationError(
          humanizeSupabaseError(error),
          /password/i.test(error.message) ? 'password' : null,
        );
      }

      // Пароль изменён — завершаем остальные сессии, но оставляем текущую.
      // Ошибка отзыва не должна отменять уже сохранённый пароль.
      try {
        const { error: revokeError } = await supabase.auth.signOut({
          scope: 'others',
        });
        if (revokeError) {
          console.warn('Не удалось завершить другие сессии:', revokeError);
        }
      } catch (revokeError) {
        console.warn('Не удалось завершить другие сессии:', revokeError);
      }

      // После recovery-сессии профиль мог ещё не загрузиться: перечитываем
      // гардероб явно, не полагаясь на порядок событий Supabase.
      const recoveryUser = updateData?.user ?? authUser;
      if (recoveryUser) {
        setAuthUser(recoveryUser);
        await loadWardrobe(recoveryUser);
      }

      setPasswordRecovery(false);
      clearAuthRedirectParams();
      pushNotice('Новый пароль сохранён');
      return { ok: true };
    },
    [authUser, loadWardrobe, pushNotice],
  );

  const cancelPasswordRecovery = useCallback(async () => {
    setPasswordRecovery(false);
    clearAuthRedirectParams();
    await supabase.auth.signOut();
  }, []);

  const demoLogin = useCallback(async () => {
    const { error } = await supabase.auth.signInAnonymously({
      options: { data: { name: 'Анна', gender: 'woman' } },
    });

    if (error) {
      return validationError(humanizeSupabaseError(error));
    }

    return { ok: true };
  }, []);

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      pushNotice(humanizeSupabaseError(error), 'error');
      return { ok: false, error: humanizeSupabaseError(error) };
    }
    return { ok: true };
  }, [pushNotice]);

  // Личный кабинет: имя и пол живут в public.profiles и сразу влияют на шапку.
  const updateProfile = useCallback(
    async (form) => {
      if (!authUser) return validationError('Нет активной сессии');

      const validation = validateProfile(form);
      if (!validation.ok) return validation;

      const name = form.name.trim();
      const gender = form.gender;

      try {
        const row = await updateProfileRow(authUser.id, { name, gender });
        setProfile((current) =>
          current ? { ...current, name: row.name, gender: row.gender } : current,
        );

        // Дублируем имя в metadata Auth, чтобы оно было доступно при
        // восстановлении профиля и в письмах Supabase.
        supabase.auth
          .updateUser({ data: { name, gender } })
          .catch((error) =>
            console.warn('Не удалось обновить metadata Auth:', error),
          );

        pushNotice('Профиль обновлён');
        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, pushNotice],
  );

  // ---------- Вещи ----------

  const addItem = useCallback(
    async (form) => {
      if (!authUser) return validationError('Нет активной сессии');

      const fields = normalizeItemFields(form);
      if (!fields.name) return validationError('Введите название вещи', 'name');
      if (fields.colors.length === 0) {
        return validationError('Выберите хотя бы один цвет');
      }
      if (fields.seasons.length === 0) {
        return validationError('Выберите хотя бы один сезон');
      }

      const itemId = crypto.randomUUID();
      let uploaded = null;

      try {
        if (fields.imageDataUrl) {
          uploaded = await uploadItemPhoto(
            authUser.id,
            itemId,
            fields.imageDataUrl,
          );
        }

        let row;
        try {
          row = await insertItemRow({
            id: itemId,
            user_id: authUser.id,
            name: fields.name,
            category: fields.category,
            colors: fields.colors,
            seasons: fields.seasons,
            custom_color: fields.customColor,
            image_path: uploaded?.path ?? null,
            image_has_alpha: uploaded?.hasAlpha ?? false,
          });
        } catch (error) {
          if (uploaded?.path) {
            await removeItemPhoto(uploaded.path).catch(() => {});
          }
          throw error;
        }

        let signedUrl = null;
        if (uploaded?.path) {
          try {
            signedUrl = await createSignedUrl(uploaded.path);
          } catch (error) {
            console.warn('Не удалось получить ссылку на фото:', error);
          }
        }

        const item = mapItemRow(row, signedUrl);
        setItems((current) => [...current, item]);
        pushNotice(`Вещь «${fields.name}» сохранена`);
        return { ok: true, item };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, pushNotice],
  );

  const updateItem = useCallback(
    async (itemId, form) => {
      if (!authUser) return validationError('Нет активной сессии');

      const existing = items.find((item) => item.id === itemId);
      if (!existing) return validationError('Вещь не найдена');

      const fields = normalizeItemFields(form);
      if (!fields.name) return validationError('Введите название вещи', 'name');
      if (fields.colors.length === 0) {
        return validationError('Выберите хотя бы один цвет');
      }
      if (fields.seasons.length === 0) {
        return validationError('Выберите хотя бы один сезон');
      }

      let nextPath = existing.imagePath ?? null;
      let nextAlpha = existing.imageHasAlpha ?? false;
      let nextSignedUrl = existing.imageDataUrl ?? null;
      let oldPathToDelete = null;
      let newlyUploadedPath = null;

      try {
        const submittedImage = fields.imageDataUrl;

        if (submittedImage && submittedImage.startsWith('data:')) {
          const uploaded = await uploadItemPhoto(
            authUser.id,
            itemId,
            submittedImage,
          );
          newlyUploadedPath = uploaded.path;
          nextPath = uploaded.path;
          nextAlpha = uploaded.hasAlpha;
          nextSignedUrl = null;

          if (existing.imagePath && existing.imagePath !== uploaded.path) {
            oldPathToDelete = existing.imagePath;
          }
        } else if (fields.removeImage) {
          nextPath = null;
          nextAlpha = false;
          nextSignedUrl = null;
          oldPathToDelete = existing.imagePath ?? null;
        }

        const row = await updateItemRow(authUser.id, itemId, {
          name: fields.name,
          category: fields.category,
          colors: fields.colors,
          seasons: fields.seasons,
          custom_color: fields.customColor,
          image_path: nextPath,
          image_has_alpha: nextAlpha,
        });

        if (nextPath && !nextSignedUrl) {
          try {
            nextSignedUrl = await createSignedUrl(nextPath);
          } catch (error) {
            console.warn('Не удалось получить ссылку на фото:', error);
          }
        }

        if (oldPathToDelete) {
          await removeItemPhoto(oldPathToDelete).catch((error) =>
            console.warn('Не удалось удалить старое фото:', error),
          );
        }

        const item = mapItemRow(row, nextSignedUrl);
        setItems((current) =>
          current.map((entry) => (entry.id === itemId ? item : entry)),
        );
        pushNotice(`Изменения вещи «${fields.name}» сохранены`);
        return { ok: true, item };
      } catch (error) {
        if (newlyUploadedPath && newlyUploadedPath !== existing.imagePath) {
          await removeItemPhoto(newlyUploadedPath).catch(() => {});
        }
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, items, pushNotice],
  );

  const removeItem = useCallback(
    async (itemId) => {
      if (!authUser) return validationError('Нет активной сессии');

      const item = items.find((entry) => entry.id === itemId);
      if (!item) return validationError('Вещь не найдена');

      try {
        if (item.imagePath) {
          await removeItemPhoto(item.imagePath).catch((error) =>
            console.warn('Не удалось удалить фото из Storage:', error),
          );
        }

        await deleteItemRow(authUser.id, itemId);

        setItems((current) => current.filter((entry) => entry.id !== itemId));
        setCapsules((current) =>
          current.map((capsule) => ({
            ...capsule,
            itemIds: capsule.itemIds.filter((id) => id !== itemId),
          })),
        );
        pushNotice(`Вещь «${item.name}» удалена`);
        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, items, pushNotice],
  );

  // ---------- Капсулы ----------

  const toggleItemInCapsule = useCallback(
    async (itemId, capsuleId) => {
      if (!authUser) return validationError('Нет активной сессии');

      const capsule = capsules.find((entry) => entry.id === capsuleId);
      if (!capsule) return validationError('Капсула не найдена');

      const hasItem = capsule.itemIds.includes(itemId);

      try {
        if (hasItem) {
          await deleteCapsuleItem(capsuleId, itemId);
        } else {
          await insertCapsuleItem(capsuleId, itemId, capsule.itemIds.length);
        }

        setCapsules((current) =>
          current.map((entry) => {
            if (entry.id !== capsuleId) return entry;
            return {
              ...entry,
              itemIds: hasItem
                ? entry.itemIds.filter((id) => id !== itemId)
                : [...entry.itemIds, itemId],
            };
          }),
        );

        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, capsules, pushNotice],
  );

  const setCapsuleItems = useCallback(
    async (capsuleId, itemIds) => {
      if (!authUser) return validationError('Нет активной сессии');

      const userItemIds = new Set(items.map((item) => item.id));
      const nextItemIds = [...new Set(itemIds)].filter((id) =>
        userItemIds.has(id),
      );

      try {
        await replaceCapsuleItems(capsuleId, nextItemIds);
        setCapsules((current) =>
          current.map((capsule) =>
            capsule.id === capsuleId
              ? { ...capsule, itemIds: nextItemIds }
              : capsule,
          ),
        );
        pushNotice('Состав капсулы сохранён');
        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, items, pushNotice],
  );

  const setActiveCapsule = useCallback(
    async (capsuleId) => {
      if (!authUser) return validationError('Нет активной сессии');

      const belongsToUser = capsules.some(
        (capsule) => capsule.id === capsuleId,
      );
      if (!belongsToUser) return validationError('Капсула не найдена');

      try {
        await saveActiveCapsule(authUser.id, capsuleId);
        setProfile((current) =>
          current ? { ...current, activeCapsuleId: capsuleId } : current,
        );
        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, capsules, pushNotice],
  );

  const createCapsule = useCallback(
    async (name) => {
      if (!authUser) return validationError('Нет активной сессии');

      const trimmedName = String(name ?? '').trim();
      if (!trimmedName) {
        return validationError('Введите название капсулы');
      }

      if (trimmedName.length > 60) {
        return validationError('Название капсулы — не длиннее 60 символов');
      }

      if (
        capsules.some(
          (capsule) => capsule.name.toLowerCase() === trimmedName.toLowerCase(),
        )
      ) {
        return validationError('Капсула с таким названием уже есть');
      }

      try {
        const row = await insertCapsule(authUser.id, trimmedName);
        const capsule = {
          id: row.id,
          userId: row.user_id,
          name: row.name,
          itemIds: [],
          createdAt: row.created_at,
        };

        setCapsules((current) => [...current, capsule]);

        try {
          await saveActiveCapsule(authUser.id, capsule.id);
          setProfile((current) =>
            current ? { ...current, activeCapsuleId: capsule.id } : current,
          );
        } catch (error) {
          console.warn('Капсула создана, но активной не стала:', error);
        }

        pushNotice(`Капсула «${trimmedName}» создана`);
        return { ok: true, capsule };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, capsules, pushNotice],
  );

  const deleteCapsule = useCallback(
    async (capsuleId) => {
      if (!authUser) return validationError('Нет активной сессии');

      const target = capsules.find((capsule) => capsule.id === capsuleId);
      if (!target) return validationError('Капсула не найдена');

      const remaining = capsules.filter((capsule) => capsule.id !== capsuleId);
      const nextActiveId =
        profile?.activeCapsuleId === capsuleId
          ? (remaining[0]?.id ?? null)
          : (profile?.activeCapsuleId ?? null);

      try {
        await deleteCapsuleRow(capsuleId);

        if (profile?.activeCapsuleId === capsuleId) {
          await saveActiveCapsule(authUser.id, nextActiveId).catch((error) =>
            console.warn('Не удалось переключить активную капсулу:', error),
          );
        }

        setCapsules(remaining);
        setProfile((current) =>
          current ? { ...current, activeCapsuleId: nextActiveId } : current,
        );
        pushNotice(`Капсула «${target.name}» удалена`);
        return { ok: true };
      } catch (error) {
        const message = humanizeSupabaseError(error);
        pushNotice(message, 'error');
        return validationError(message);
      }
    },
    [authUser, capsules, profile, pushNotice],
  );

  // «Сбросить к демо» возвращает текущему пользователю 14 стартовых вещей
  // и удаляет его капсулы. Данные других аккаунтов RLS недоступны.
  const resetToDemo = useCallback(async () => {
    if (!authUser) return validationError('Нет активной сессии');

    try {
      const paths = items.map((item) => item.imagePath).filter(Boolean);
      if (paths.length > 0) {
        await removeItemPhotos(paths).catch((error) =>
          console.warn('Не удалось удалить фото при сбросе:', error),
        );
      }

      await deleteAllUserItems(authUser.id);
      await deleteAllUserCapsules(authUser.id);
      await seedDemoItems(authUser.id);
      await saveActiveCapsule(authUser.id, null);

      const [nextItems, nextCapsules] = await Promise.all([
        loadItems(authUser.id),
        loadCapsules(authUser.id),
      ]);

      setItems(nextItems);
      setCapsules(nextCapsules);
      setProfile((current) =>
        current ? { ...current, activeCapsuleId: null } : current,
      );

      pushNotice('Гардероб сброшен к демо');
      return { ok: true };
    } catch (error) {
      const message = humanizeSupabaseError(error);
      pushNotice(message, 'error');
      return validationError(message);
    }
  }, [authUser, items, pushNotice]);

  return {
    authUser,
    currentUser,
    items,
    capsules,
    activeCapsuleId,
    activeCapsule,
    capsuleItems,
    isAuthLoading,
    isDataLoading,
    loadError,
    passwordRecovery,
    notice,
    providerLabel: authUser?.is_anonymous ? PROVIDER_ANONYMOUS : PROVIDER_EMAIL,
    login,
    register,
    resetPassword,
    updatePassword,
    cancelPasswordRecovery,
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
    reload,
  };
}
