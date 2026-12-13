// Студийная доска образа (lookbook board).
//
// Пять групп — «Верх», «Верхняя одежда», «Низ», «Обувь» и «Аксессуары».
// В каждой группе может лежать несколько вещей: вручную пользователь может
// добавить столько вещей, сколько выбрал, например шарф и шапку одновременно.
// Капсула переносит только тот состав, который предложен в её готовом образе.
// В состоянии храним только id вещей, поэтому после редактирования или
// удаления вещи доска автоматически читает актуальную запись.

export const LOOKBOOK_SLOTS = [
  {
    id: 'top',
    label: 'Верх',
    shortLabel: 'Верх',
    hint: 'Топы, рубашки и свитеры',
    categories: ['tops', 'shirts_sweaters'],
  },
  {
    id: 'layer',
    label: 'Верхняя одежда',
    shortLabel: 'Верхняя одежда',
    hint: 'Жакеты, куртки и пальто',
    categories: ['outerwear'],
  },
  {
    id: 'bottom',
    label: 'Низ',
    shortLabel: 'Низ',
    hint: 'Брюки, джинсы и юбки',
    categories: ['bottom'],
  },
  {
    id: 'shoes',
    label: 'Обувь',
    shortLabel: 'Обувь',
    hint: 'Кеды, ботинки и туфли',
    categories: ['shoes'],
  },
  {
    id: 'accessory',
    label: 'Аксессуары',
    shortLabel: 'Аксессуар',
    hint: 'Ремни, шарфы, шапки и другие детали',
    categories: ['accessory'],
  },
];

export const LOOKBOOK_SLOT_IDS = LOOKBOOK_SLOTS.map((slot) => slot.id);

export const LOOKBOOK_SLOT_BY_CATEGORY = {
  tops: 'top',
  shirts_sweaters: 'top',
  outerwear: 'layer',
  bottom: 'bottom',
  shoes: 'shoes',
  accessory: 'accessory',
};

export const LOOKBOOK_SLOT_MAP = Object.fromEntries(
  LOOKBOOK_SLOTS.map((slot) => [slot.id, slot]),
);

export const REQUIRED_LOOKBOOK_SLOT_IDS = ['top', 'bottom', 'shoes'];

export function getLookbookSlot(category) {
  return LOOKBOOK_SLOT_BY_CATEGORY[category] ?? null;
}

// Возвращает массив id для группы. Поддерживает старый одиночный id, чтобы
// горячая перезагрузка и старые состояния не ломали доску.
export function getLookbookSlotItemIds(look, slotId) {
  const value = look?.[slotId];

  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value) return [value];
  return [];
}

export function createEmptyLookbookLook() {
  return Object.fromEntries(LOOKBOOK_SLOT_IDS.map((slotId) => [slotId, []]));
}

function cloneLookbookLook(look) {
  return Object.fromEntries(
    LOOKBOOK_SLOT_IDS.map((slotId) => [slotId, [...getLookbookSlotItemIds(look, slotId)]]),
  );
}

export function isItemInLookbook(look, itemId) {
  if (!itemId) return false;
  return LOOKBOOK_SLOT_IDS.some((slotId) =>
    getLookbookSlotItemIds(look, slotId).includes(itemId),
  );
}

// Добавляет одну вещь в её группу. Повторный клик не создаёт дубль — этим
// управляет интерфейс, который снимает уже стоящую вещь.
export function addItemToLookbook(look, item) {
  const next = cloneLookbookLook(look);
  const slotId = getLookbookSlot(item?.category);

  if (!slotId) return next;
  if (!next[slotId].includes(item.id)) next[slotId].push(item.id);
  return next;
}

export function removeItemFromLookbook(look, slotId, itemId) {
  const next = cloneLookbookLook(look);

  if (!LOOKBOOK_SLOT_IDS.includes(slotId)) return next;
  next[slotId] = next[slotId].filter((id) => id !== itemId);
  return next;
}

// Раскладывает набор вещей по группам. Используется для готового образа из
// капсулы: переносится ровно тот состав, который предложил движок, без добора
// остальных вещей капсулы. В одной группе может оказаться несколько вещей —
// например, топ и рубашка/свитер в «Верхе».
export function applyItemsToLookbook(look, items) {
  const next = cloneLookbookLook(look);

  items.filter(Boolean).forEach((item) => {
    const slotId = getLookbookSlot(item.category);
    if (slotId && !next[slotId].includes(item.id)) next[slotId].push(item.id);
  });

  return next;
}

export function hasLookbookItems(look) {
  return LOOKBOOK_SLOT_IDS.some(
    (slotId) => getLookbookSlotItemIds(look, slotId).length > 0,
  );
}

export function getFilledLookbookSlotCount(look) {
  return LOOKBOOK_SLOT_IDS.filter(
    (slotId) => getLookbookSlotItemIds(look, slotId).length > 0,
  ).length;
}

export function getLookbookItemIds(look) {
  return LOOKBOOK_SLOT_IDS.flatMap((slotId) =>
    getLookbookSlotItemIds(look, slotId),
  );
}

export function getLookbookItems(look, items) {
  const byId = new Map(items.map((item) => [item.id, item]));

  return LOOKBOOK_SLOTS.flatMap((slot) =>
    getLookbookSlotItemIds(look, slot.id)
      .map((itemId, index) => ({
        slot,
        item: byId.get(itemId) ?? null,
        index,
      }))
      .filter((entry) => Boolean(entry.item)),
  );
}
