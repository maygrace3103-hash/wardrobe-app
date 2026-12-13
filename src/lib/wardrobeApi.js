// Доступ к данным «Цифрового гардероба» в Supabase.
//
// Таблицы: profiles, items, capsules, capsule_items.
// Фото лежат в приватном Storage bucket item-photos по пути {user_id}/{item_id}.jpg|png.
// Все запросы идут от авторизованного пользователя, поэтому доступ ограничивают
// политики RLS из supabase/schema.sql, а не клиентский фильтр.
import { ITEM_PHOTOS_BUCKET, supabase } from './supabase.js';
import { SEED_ITEMS } from '../data/seed.js';

// Ссылки на фото живут час: этого хватает на просмотр гардероба, а утечка
// адреса не оставляет фото доступным на сутки.
export const SIGNED_URL_TTL_SECONDS = 60 * 60;

// Те же лимиты продублированы check-ограничениями в supabase/schema.sql.
export const ITEM_NAME_MAX_LENGTH = 100;
export const CAPSULE_NAME_MAX_LENGTH = 60;
export const ITEM_COLLECTION_MAX_LENGTH = 10;

// Одновременные загрузки демо-профиля делят одно засеивание.
const demoSeedPromises = new Map();

function assertItemPayload(payload) {
  if (typeof payload?.name === 'string') {
    const name = payload.name.trim();
    if (name.length > ITEM_NAME_MAX_LENGTH) {
      throw new Error(
        `Название вещи — не длиннее ${ITEM_NAME_MAX_LENGTH} символов`,
      );
    }
  }

  const collections = [
    ['colors', 'цветов'],
    ['seasons', 'сезонов'],
  ];

  collections.forEach(([field, label]) => {
    const values = payload?.[field];
    if (Array.isArray(values) && values.length > ITEM_COLLECTION_MAX_LENGTH) {
      throw new Error(
        `Можно выбрать не больше ${ITEM_COLLECTION_MAX_LENGTH} ${label}`,
      );
    }
  });
}

function assertCapsuleName(name) {
  if (String(name ?? '').trim().length > CAPSULE_NAME_MAX_LENGTH) {
    throw new Error(
      `Название капсулы — не длиннее ${CAPSULE_NAME_MAX_LENGTH} символов`,
    );
  }
}

// ---------- Преобразование строк БД в форму интерфейса ----------

export function mapProfileRow(row, authUser) {
  const isAnonymous =
    Boolean(authUser?.is_anonymous) ||
    authUser?.app_metadata?.provider === 'anonymous';

  return {
    id: row.id,
    name: row.name,
    gender: row.gender,
    isDemo: Boolean(row.is_demo),
    activeCapsuleId: row.active_capsule_id ?? null,
    createdAt: row.created_at,
    email: authUser?.email ?? '',
    provider: isAnonymous ? 'anonymous' : 'email',
  };
}

export function mapItemRow(row, signedUrl) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    category: row.category,
    colors: Array.isArray(row.colors) ? row.colors : [],
    seasons: Array.isArray(row.seasons) ? row.seasons : [],
    customColor: row.custom_color ?? null,
    // Для интерфейса это готовая ссылка на фото (signed URL), а не data-URL.
    imageDataUrl: signedUrl ?? null,
    imagePath: row.image_path ?? null,
    imageHasAlpha: Boolean(row.image_has_alpha),
    createdAt: row.created_at,
  };
}

// ---------- Ошибки ----------

export function humanizeSupabaseError(error) {
  const rawMessage = error?.message ?? error;
  const message = typeof rawMessage === 'string' ? rawMessage : '';

  if (/Invalid login credentials/i.test(message)) {
    return 'Неверный email или пароль';
  }
  if (/Email not confirmed/i.test(message)) {
    return 'Подтвердите email по ссылке из письма, затем войдите снова';
  }
  if (/User already registered|already registered/i.test(message)) {
    return 'Пользователь с таким email уже зарегистрирован';
  }
  if (/Auth session missing/i.test(message)) {
    return 'Ссылка восстановления устарела. Запросите новое письмо и откройте его заново';
  }
  if (/Password should be at least/i.test(message)) {
    return 'Пароль — не короче 6 символов';
  }
  if (/Anonymous sign-ins are disabled|anonymous sign-ins are disabled/i.test(message)) {
    return 'Демо-вход выключен: включите Anonymous Sign-Ins в Supabase → Authentication → Providers';
  }
  if (/duplicate key|unique constraint/i.test(message)) {
    return 'Такая запись уже существует. Проверьте название капсулы';
  }
  if (/row-level security|permission denied/i.test(message)) {
    return 'Нет доступа к данным. Проверьте вход и политики RLS из supabase/schema.sql';
  }
  if (/Bucket not found/i.test(message)) {
    return 'Storage bucket item-photos не найден. Выполните supabase/schema.sql в SQL Editor';
  }
  if (/rate limit|too many requests|over_email_send_rate_limit/i.test(message)) {
    return 'Слишком много попыток. Подождите немного и повторите';
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) {
    return 'Нет связи с Supabase. Проверьте интернет и переменные окружения';
  }
  if (/Invalid API key|apikey/i.test(message)) {
    return 'Неверный VITE_SUPABASE_ANON_KEY. Проверьте .env.local';
  }

  return message || 'Не удалось выполнить действие';
}

// ---------- Профиль ----------

export async function loadProfile(authUser) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) throw error;
  if (data) return data;

  // Триггер handle_new_user обычно создаёт профиль сразу. Если строка ещё
  // не видна (редкий сбой), создаём её сами — политика profiles_insert_own
  // разрешает вставку только собственного id.
  const metadata = authUser.user_metadata ?? {};
  const name =
    typeof metadata.name === 'string' && metadata.name.trim()
      ? metadata.name.trim().slice(0, 40)
      : authUser.is_anonymous
        ? 'Анна'
        : 'Гость';
  const gender =
    metadata.gender === 'woman' || metadata.gender === 'man'
      ? metadata.gender
      : authUser.is_anonymous
        ? 'woman'
        : null;

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: authUser.id,
      name,
      gender,
      is_demo: Boolean(authUser.is_anonymous),
    })
    .select()
    .single();

  if (insertError) {
    // Профиль мог появиться между select и insert — перечитываем.
    const { data: retried, error: retryError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();
    if (retryError) throw insertError;
    if (retried) return retried;
    throw insertError;
  }

  return created;
}

export async function updateProfileRow(userId, { name, gender }) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ name, gender })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function saveActiveCapsule(userId, capsuleId) {
  const { error } = await supabase
    .from('profiles')
    .update({ active_capsule_id: capsuleId })
    .eq('id', userId);

  if (error) throw error;
}

// ---------- Storage: фото вещей ----------

function dataUrlToBlob(dataUrl) {
  const [header, base64] = String(dataUrl).split(',');
  const mime = /data:(.*?);/.exec(header)?.[1] ?? 'image/jpeg';
  const binary = atob(base64 ?? '');
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mime });
}

export async function uploadItemPhoto(userId, itemId, dataUrl) {
  const blob = dataUrlToBlob(dataUrl);
  const isPng = blob.type === 'image/png';
  const extension = isPng ? 'png' : 'jpg';
  const contentType = isPng ? 'image/png' : 'image/jpeg';
  const path = `${userId}/${itemId}.${extension}`;

  const { error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .upload(path, blob, {
      contentType,
      upsert: true,
      cacheControl: '3600',
    });

  if (error) throw error;

  // compressImageFile возвращает PNG, если фон удалён или в исходнике уже
  // была прозрачность; PNG всегда считается изображением с alpha-каналом.
  return { path, hasAlpha: isPng };
}

export async function removeItemPhoto(path) {
  if (!path) return;
  const { error } = await supabase.storage.from(ITEM_PHOTOS_BUCKET).remove([path]);
  if (error) throw error;
}

export async function removeItemPhotos(paths) {
  const unique = [...new Set((paths ?? []).filter(Boolean))];
  if (unique.length === 0) return;

  const { error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .remove(unique);
  if (error) throw error;
}

export async function createSignedUrl(path) {
  if (!path) return null;

  const { data, error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error) throw error;
  return data?.signedUrl ?? null;
}

export async function createSignedUrlMap(paths) {
  const unique = [...new Set((paths ?? []).filter(Boolean))];
  const map = new Map();
  if (unique.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error) throw error;

  (data ?? []).forEach((entry) => {
    if (entry?.path && entry.signedUrl && !entry.error) {
      map.set(entry.path, entry.signedUrl);
    }
  });

  return map;
}

// ---------- Чтение гардероба ----------

export async function loadItems(userId) {
  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const signedUrls = await createSignedUrlMap(
    data.map((row) => row.image_path),
  );

  return data.map((row) => mapItemRow(row, signedUrls.get(row.image_path) ?? null));
}

export async function loadCapsules(userId) {
  const { data: capsuleRows, error } = await supabase
    .from('capsules')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const capsuleIds = capsuleRows.map((capsule) => capsule.id);
  const itemIdsByCapsule = new Map(capsuleRows.map((capsule) => [capsule.id, []]));

  if (capsuleIds.length > 0) {
    const { data: links, error: linkError } = await supabase
      .from('capsule_items')
      .select('capsule_id, item_id, position')
      .in('capsule_id', capsuleIds)
      .order('position', { ascending: true });

    if (linkError) throw linkError;

    links.forEach((link) => {
      itemIdsByCapsule.get(link.capsule_id)?.push(link.item_id);
    });
  }

  return capsuleRows.map((capsule) => ({
    id: capsule.id,
    userId: capsule.user_id,
    name: capsule.name,
    itemIds: itemIdsByCapsule.get(capsule.id) ?? [],
    createdAt: capsule.created_at,
  }));
}

export async function loadWardrobeData(authUser) {
  const profileRow = await loadProfile(authUser);
  let items = await loadItems(authUser.id);

  // Демо-профиль: если он пуст, один раз загружаем 14 стартовых вещей.
  // Promise-замок не даёт двум одновременным загрузкам (StrictMode, повторный
  // SIGNED_IN) засеять набор дважды.
  if (profileRow.is_demo && items.length === 0) {
    if (!demoSeedPromises.has(authUser.id)) {
      const seeding = seedDemoItems(authUser.id).finally(() => {
        demoSeedPromises.delete(authUser.id);
      });
      demoSeedPromises.set(authUser.id, seeding);
    }

    await demoSeedPromises.get(authUser.id);
    items = await loadItems(authUser.id);
  }

  const capsules = await loadCapsules(authUser.id);

  return {
    profile: mapProfileRow(profileRow, authUser),
    items,
    capsules,
  };
}

export async function seedDemoItems(userId) {
  const rows = SEED_ITEMS.map((item) => ({
    user_id: userId,
    name: item.name,
    category: item.category,
    colors: [...item.colors],
    seasons: [...item.seasons],
    custom_color: null,
    image_path: null,
    image_has_alpha: false,
    created_at: item.createdAt,
  }));

  const { error } = await supabase.from('items').insert(rows);
  if (error) throw error;
}

// ---------- Вещи ----------

export async function insertItemRow(row) {
  assertItemPayload(row);

  const { data, error } = await supabase
    .from('items')
    .insert(row)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateItemRow(userId, itemId, patch) {
  assertItemPayload(patch);

  const { data, error } = await supabase
    .from('items')
    .update(patch)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteItemRow(userId, itemId) {
  const { error } = await supabase
    .from('items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function deleteAllUserItems(userId) {
  const { error } = await supabase
    .from('items')
    .delete()
    .eq('user_id', userId);

  if (error) throw error;
}

// ---------- Капсулы ----------

export async function insertCapsule(userId, name) {
  assertCapsuleName(name);

  const { data, error } = await supabase
    .from('capsules')
    .insert({ user_id: userId, name })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteCapsuleRow(capsuleId) {
  const { error } = await supabase
    .from('capsules')
    .delete()
    .eq('id', capsuleId);

  if (error) throw error;
}

export async function deleteAllUserCapsules(userId) {
  const { error } = await supabase
    .from('capsules')
    .delete()
    .eq('user_id', userId);

  if (error) throw error;
}

export async function insertCapsuleItem(capsuleId, itemId, position) {
  const { error } = await supabase
    .from('capsule_items')
    .insert({ capsule_id: capsuleId, item_id: itemId, position });

  if (error) throw error;
}

export async function deleteCapsuleItem(capsuleId, itemId) {
  const { error } = await supabase
    .from('capsule_items')
    .delete()
    .eq('capsule_id', capsuleId)
    .eq('item_id', itemId);

  if (error) throw error;
}

export async function replaceCapsuleItems(capsuleId, itemIds) {
  const { error: deleteError } = await supabase
    .from('capsule_items')
    .delete()
    .eq('capsule_id', capsuleId);

  if (deleteError) throw deleteError;

  if (itemIds.length === 0) return;

  const rows = itemIds.map((itemId, index) => ({
    capsule_id: capsuleId,
    item_id: itemId,
    position: index,
  }));

  const { error: insertError } = await supabase
    .from('capsule_items')
    .insert(rows);

  if (insertError) throw insertError;
}
