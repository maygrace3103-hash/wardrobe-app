import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  storage: {
    from: vi.fn(),
  },
}));

vi.mock('./supabase.js', () => ({
  supabase: supabaseMock,
  ITEM_PHOTOS_BUCKET: 'item-photos',
}));

import {
  createSignedUrlMap,
  humanizeSupabaseError,
  insertCapsule,
  insertItemRow,
  loadWardrobeData,
  mapItemRow,
  mapProfileRow,
  replaceCapsuleItems,
  SIGNED_URL_TTL_SECONDS,
  updateItemRow,
  uploadItemPhoto,
} from './wardrobeApi.js';

beforeEach(() => {
  supabaseMock.from.mockReset();
  supabaseMock.storage.from.mockReset();
});

describe('wardrobeApi: маппинг профиля и вещи', () => {
  it('преобразует профиль email-аккаунта и анонимного демо-профиля', () => {
    const row = {
      id: 'user-1',
      name: 'Анна',
      gender: 'woman',
      is_demo: false,
      active_capsule_id: 'capsule-1',
      created_at: '2026-12-13T10:00:00.000Z',
    };

    expect(
      mapProfileRow(row, {
        email: 'anna@example.com',
        is_anonymous: false,
        app_metadata: { provider: 'email' },
      }),
    ).toEqual({
      id: 'user-1',
      name: 'Анна',
      gender: 'woman',
      isDemo: false,
      activeCapsuleId: 'capsule-1',
      createdAt: '2026-12-13T10:00:00.000Z',
      email: 'anna@example.com',
      provider: 'email',
    });

    expect(
      mapProfileRow(
        { ...row, is_demo: true, active_capsule_id: null },
        {
          email: null,
          is_anonymous: true,
          app_metadata: { provider: 'anonymous' },
        },
      ),
    ).toMatchObject({
      isDemo: true,
      activeCapsuleId: null,
      email: '',
      provider: 'anonymous',
    });

    expect(
      mapProfileRow(row, {
        email: 'demo@example.com',
        is_anonymous: false,
        app_metadata: { provider: 'anonymous' },
      }).provider,
    ).toBe('anonymous');
  });

  it('преобразует вещь, custom color, signed URL и прозрачность', () => {
    const row = {
      id: 'item-1',
      user_id: 'user-1',
      name: 'Бежевый тренч',
      category: 'outerwear',
      colors: ['beige', 'custom'],
      seasons: ['spring', 'autumn'],
      custom_color: { name: 'Тауп', hue: 30, style: 'muted' },
      image_path: 'user-1/item-1.jpg',
      image_has_alpha: false,
      created_at: '2026-12-13T10:05:00.000Z',
    };

    expect(mapItemRow(row, 'https://storage.example/signed')).toEqual({
      id: 'item-1',
      userId: 'user-1',
      name: 'Бежевый тренч',
      category: 'outerwear',
      colors: ['beige', 'custom'],
      seasons: ['spring', 'autumn'],
      customColor: { name: 'Тауп', hue: 30, style: 'muted' },
      imageDataUrl: 'https://storage.example/signed',
      imagePath: 'user-1/item-1.jpg',
      imageHasAlpha: false,
      createdAt: '2026-12-13T10:05:00.000Z',
    });

    expect(
      mapItemRow(
        { ...row, image_path: null, image_has_alpha: true, custom_color: null },
        null,
      ),
    ).toMatchObject({
      customColor: null,
      imageDataUrl: null,
      imagePath: null,
      imageHasAlpha: true,
    });

    expect(SIGNED_URL_TTL_SECONDS).toBe(3_600);
  });
});

describe('wardrobeApi: человекочитаемые ошибки Supabase', () => {
  it.each([
    ['Invalid login credentials', 'Неверный email или пароль'],
    [
      'Email not confirmed',
      'Подтвердите email по ссылке из письма, затем войдите снова',
    ],
    [
      'User already registered',
      'Пользователь с таким email уже зарегистрирован',
    ],
    [
      'Password should be at least 6 characters',
      'Пароль — не короче 6 символов',
    ],
    [
      'Anonymous sign-ins are disabled',
      'Демо-вход выключен: включите Anonymous Sign-Ins',
    ],
    [
      'duplicate key value violates unique constraint',
      'Такая запись уже существует',
    ],
    [
      'permission denied for table items',
      'Нет доступа к данным',
    ],
    [
      'Bucket not found',
      'Storage bucket item-photos не найден',
    ],
    [
      'Failed to fetch',
      'Нет связи с Supabase',
    ],
    [
      'Auth session missing!',
      'Ссылка восстановления устарела',
    ],
  ])('переводит «%s» в понятное сообщение', (raw, expected) => {
    expect(humanizeSupabaseError(new Error(raw))).toContain(expected);
  });

  it('не прячет неизвестную ошибку и умеет принимать строку', () => {
    expect(humanizeSupabaseError(new Error('Something unexpected'))).toBe(
      'Something unexpected',
    );
    expect(humanizeSupabaseError('Raw message')).toBe('Raw message');
    expect(humanizeSupabaseError({})).toBe('Не удалось выполнить действие');
  });
});

describe('wardrobeApi: загрузка фото в Storage', () => {
  it('загружает JPEG как .jpg без прозрачности', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.storage.from.mockReturnValue({ upload });

    const result = await uploadItemPhoto(
      'user-1',
      'item-1',
      'data:image/jpeg;base64,anBlZw==',
    );

    expect(result).toEqual({
      path: 'user-1/item-1.jpg',
      hasAlpha: false,
    });
    expect(supabaseMock.storage.from).toHaveBeenCalledWith('item-photos');

    const [path, blob, options] = upload.mock.calls[0];
    expect(path).toBe('user-1/item-1.jpg');
    expect(blob.type).toBe('image/jpeg');
    expect(options).toEqual({
      contentType: 'image/jpeg',
      upsert: true,
      cacheControl: '3600',
    });
  });

  it('загружает PNG как .png с hasAlpha: true', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.storage.from.mockReturnValue({ upload });

    const result = await uploadItemPhoto(
      'user-1',
      'item-2',
      'data:image/png;base64,cG5n',
    );

    expect(result).toEqual({
      path: 'user-1/item-2.png',
      hasAlpha: true,
    });

    const [path, blob, options] = upload.mock.calls[0];
    expect(path).toBe('user-1/item-2.png');
    expect(blob.type).toBe('image/png');
    expect(options.contentType).toBe('image/png');
  });

  it('пробрасывает ошибку Storage', async () => {
    const storageError = new Error('storage failed');
    const upload = vi.fn().mockResolvedValue({ error: storageError });
    supabaseMock.storage.from.mockReturnValue({ upload });

    await expect(
      uploadItemPhoto(
        'user-1',
        'item-3',
        'data:image/jpeg;base64,anBlZw==',
      ),
    ).rejects.toBe(storageError);
  });
});

describe('wardrobeApi: signed URL', () => {
  it('дедуплицирует пути и пропускает ошибку отдельного файла', async () => {
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [
        { path: 'a.jpg', signedUrl: 'https://signed/a' },
        { path: 'b.jpg', signedUrl: 'https://signed/b' },
        {
          path: 'c.jpg',
          signedUrl: null,
          error: 'not found',
        },
      ],
      error: null,
    });
    supabaseMock.storage.from.mockReturnValue({ createSignedUrls });

    const map = await createSignedUrlMap([
      'a.jpg',
      'a.jpg',
      null,
      'b.jpg',
      'c.jpg',
    ]);

    expect(createSignedUrls).toHaveBeenCalledWith(
      ['a.jpg', 'b.jpg', 'c.jpg'],
      SIGNED_URL_TTL_SECONDS,
    );
    expect(map.size).toBe(2);
    expect(map.get('a.jpg')).toBe('https://signed/a');
    expect(map.get('b.jpg')).toBe('https://signed/b');
    expect(map.has('c.jpg')).toBe(false);
  });

  it('не обращается к Storage для пустого списка', async () => {
    const map = await createSignedUrlMap([null, undefined, '']);

    expect(map.size).toBe(0);
    expect(supabaseMock.storage.from).not.toHaveBeenCalled();
  });

  it('пробрасывает общую ошибку Storage', async () => {
    const storageError = new Error('signed urls failed');
    supabaseMock.storage.from.mockReturnValue({
      createSignedUrls: vi.fn().mockResolvedValue({
        data: null,
        error: storageError,
      }),
    });

    await expect(createSignedUrlMap(['a.jpg'])).rejects.toBe(storageError);
  });
});

describe('wardrobeApi: демо-набор', () => {
  it('засеивает 14 вещей один раз и не дублирует их при повторной загрузке', async () => {
    const demoProfile = {
      id: 'demo-user',
      name: 'Анна',
      gender: 'woman',
      is_demo: true,
      active_capsule_id: null,
      created_at: '2026-12-13T10:00:00.000Z',
    };
    const demoItems = Array.from({ length: 14 }, (_, index) => ({
      id: `demo-item-${index + 1}`,
      user_id: 'demo-user',
      name: `Демо-вещь ${index + 1}`,
      category: 'tops',
      colors: ['white'],
      seasons: ['winter'],
      custom_color: null,
      image_path: null,
      image_has_alpha: false,
      created_at: `2026-01-10T09:${String(index).padStart(2, '0')}:00.000Z`,
    }));
    const demoUser = {
      id: 'demo-user',
      email: null,
      is_anonymous: true,
      app_metadata: { provider: 'anonymous' },
      user_metadata: {},
    };

    let itemsSelectCalls = 0;
    const seedInsert = vi.fn().mockResolvedValue({ error: null });

    supabaseMock.from.mockImplementation((table) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: demoProfile, error: null }),
            }),
          }),
        };
      }

      if (table === 'items') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => {
                const data = itemsSelectCalls === 0 ? [] : demoItems;
                itemsSelectCalls += 1;
                return { data, error: null };
              },
            }),
          }),
          insert: seedInsert,
        };
      }

      if (table === 'capsules') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }

      throw new Error(`Неожиданная таблица: ${table}`);
    });

    const firstLoad = await loadWardrobeData(demoUser);
    const secondLoad = await loadWardrobeData(demoUser);

    expect(firstLoad.profile).toMatchObject({
      id: 'demo-user',
      isDemo: true,
      provider: 'anonymous',
    });
    expect(firstLoad.items).toHaveLength(14);
    expect(secondLoad.items).toHaveLength(14);
    expect(seedInsert).toHaveBeenCalledTimes(1);

    const insertedRows = seedInsert.mock.calls[0][0];
    expect(insertedRows).toHaveLength(14);
    insertedRows.forEach((row) => {
      expect(row.user_id).toBe('demo-user');
      expect(row.image_path).toBeNull();
    });
  });
});

describe('wardrobeApi: состав капсулы', () => {
  it('удаляет старый состав и вставляет новый с порядком position', async () => {
    const deleteEq = vi.fn().mockResolvedValue({ error: null });
    const deleteFn = vi.fn(() => ({ eq: deleteEq }));
    const insert = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.from.mockReturnValue({ delete: deleteFn, insert });

    await replaceCapsuleItems('capsule-1', ['item-b', 'item-a']);

    expect(supabaseMock.from).toHaveBeenCalledWith('capsule_items');
    expect(deleteFn).toHaveBeenCalledTimes(1);
    expect(deleteEq).toHaveBeenCalledWith('capsule_id', 'capsule-1');
    expect(insert).toHaveBeenCalledWith([
      { capsule_id: 'capsule-1', item_id: 'item-b', position: 0 },
      { capsule_id: 'capsule-1', item_id: 'item-a', position: 1 },
    ]);
  });

  it('для пустого состава только очищает капсулу', async () => {
    const deleteEq = vi.fn().mockResolvedValue({ error: null });
    const deleteFn = vi.fn(() => ({ eq: deleteEq }));
    const insert = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.from.mockReturnValue({ delete: deleteFn, insert });

    await replaceCapsuleItems('capsule-1', []);

    expect(deleteEq).toHaveBeenCalledWith('capsule_id', 'capsule-1');
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('wardrobeApi: ограничения размеров полей', () => {
  const validItem = {
    name: 'Белая футболка',
    category: 'tops',
    colors: ['white'],
    seasons: ['winter'],
  };

  it('отклоняет название вещи длиннее 100 символов', async () => {
    await expect(
      insertItemRow({ ...validItem, name: 'я'.repeat(101) }),
    ).rejects.toThrow('не длиннее 100 символов');
    expect(supabaseMock.from).not.toHaveBeenCalled();
  });

  it('отклоняет больше 10 цветов или сезонов', async () => {
    await expect(
      insertItemRow({
        ...validItem,
        colors: Array.from({ length: 11 }, (_, index) => `color-${index}`),
      }),
    ).rejects.toThrow('не больше 10 цветов');

    await expect(
      updateItemRow('user-1', 'item-1', {
        ...validItem,
        seasons: Array.from({ length: 11 }, (_, index) => `season-${index}`),
      }),
    ).rejects.toThrow('не больше 10 сезонов');
    expect(supabaseMock.from).not.toHaveBeenCalled();
  });

  it('отклоняет название капсулы длиннее 60 символов', async () => {
    await expect(insertCapsule('user-1', 'к'.repeat(61))).rejects.toThrow(
      'не длиннее 60 символов',
    );
    expect(supabaseMock.from).not.toHaveBeenCalled();
  });
});
