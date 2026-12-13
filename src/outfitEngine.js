// Движок сочетаемости. Чистые функции без зависимостей от React и DOM:
// принимают вещи, возвращают совместимые вещи и готовые комплекты.
// Правила — из PRD, раздел 7.
//
// Шесть категорий: tops, shirts_sweaters, outerwear, bottom, shoes, accessory.
// Формула комплекта: основа (топ или рубашка/свитер) + низ + обувь
// + опционально верхняя одежда + опционально аксессуар.
// Второй слой поверх топа — рубашка/свитер; верхняя одежда учитывает сезон.

import {
  getCommonSeasons,
  getItemColors,
  getItemSeasons,
  getItemTones,
  getSeasonsLabel,
  seasonsOverlap,
} from './data/meta.js';

const LEVEL_RANK = { neutral: 0, match: 1, contrast: 2 };
const PAIR_SCORE = { neutral: 2, match: 1, contrast: -1 };
const CATEGORY_ORDER = { tops: 0, shirts_sweaters: 1, outerwear: 2, bottom: 3, shoes: 4, accessory: 5 };

const KIND_LABELS = {
  layered: 'многослойный комплект',
  outer: 'комплект с верхней одеждой',
  mid: 'комплект со вторым слоем',
  base: 'базовый комплект',
};

// Сезон совместим, если массивы сезонов пересекаются.
export function isSeasonCompatible(a, b) {
  if (!a || !b) return false;
  return seasonsOverlap(getItemSeasons(a), getItemSeasons(b));
}

// Цветовое отношение: neutral — сочетается со всем, match — общий тон,
// contrast — разные температурные группы (показываем как «смелый контраст»).
export function getColorRelation(a, b) {
  const tonesA = getItemTones(a);
  const tonesB = getItemTones(b);

  if (tonesA.includes('neutral') || tonesB.includes('neutral')) {
    return { level: 'neutral', toneA: 'neutral', toneB: 'neutral' };
  }

  const sharedTone = tonesA.find((tone) => tonesB.includes(tone));
  if (sharedTone) {
    return { level: 'match', toneA: sharedTone, toneB: sharedTone };
  }

  return {
    level: 'contrast',
    toneA: tonesA[0] ?? 'neutral',
    toneB: tonesB[0] ?? 'neutral',
  };
}

export function getColorRelationLabel(level) {
  if (level === 'match') return 'в тон';
  if (level === 'contrast') return 'смелый контраст';
  return 'нейтрально';
}

// Совместимые вещи для выбранной: только другие категории и совместимый сезон.
export function getCompatibleItems(item, items) {
  if (!item) return [];
  return items
    .filter((other) => other.id !== item.id && other.category !== item.category)
    .filter((other) => isSeasonCompatible(item, other))
    .map((other) => ({ item: other, relation: getColorRelation(item, other) }))
    .sort(
      (x, y) =>
        LEVEL_RANK[x.relation.level] - LEVEL_RANK[y.relation.level] ||
        (CATEGORY_ORDER[x.item.category] ?? 9) - (CATEGORY_ORDER[y.item.category] ?? 9) ||
        x.item.name.localeCompare(y.item.name, 'ru'),
    );
}

function allSeasonsCompatible(list) {
  return getCommonSeasons(list).length > 0;
}

function pairScoreSum(list) {
  let score = 0;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      score += PAIR_SCORE[getColorRelation(list[i], list[j]).level];
    }
  }
  return score;
}

function scoreOutfit(list) {
  let score = pairScoreSum(list);
  const commonSeasons = getCommonSeasons(list);
  if (commonSeasons.length > 0) score += 1;
  return score;
}

// Базовые нейтральные оттенки: и в палитре, и в названиях своих цветов.
// Коричневый, беж, тауп, графит и тёмно-синий деним — тоже нейтральные.
const NEUTRAL_PALETTE_IDS = new Set(['black', 'white', 'grey', 'beige', 'navy', 'brown']);

const NEUTRAL_CUSTOM_ROOTS = [
  'бел',
  'молоч',
  'молок',
  'крем',
  'сливоч',
  'айвори',
  'слонов',
  'беж',
  'сер',
  'графит',
  'антрацит',
  'черн',
  'корич',
  'шоколад',
  'кофей',
  'каштан',
  'карамел',
  'тауп',
  'деним',
  'мокр',
];

function normalizeColorName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]/g, '');
}

function colorEntryIsNeutral(entry) {
  if (entry.id !== 'custom') return NEUTRAL_PALETTE_IDS.has(entry.id);

  const normalized = normalizeColorName(entry.label);
  if (!normalized) return entry.tone === 'neutral';
  if (NEUTRAL_CUSTOM_ROOTS.some((root) => normalized.includes(root))) return true;
  return entry.tone === 'neutral';
}

function isNeutralItem(item) {
  if (!item) return false;
  return getItemColors(item).every(colorEntryIsNeutral);
}

// Сезоны комплекта — общее пересечение массивов seasons всех вещей.
function getOutfitSeasons(list) {
  return getCommonSeasons(list);
}

// Цветовая гамма комплекта: нейтральные базовые оттенки не считаются акцентом.
function describePalette(list) {
  const coloredItems = list.filter((item) => !isNeutralItem(item));

  if (coloredItems.length === 0) {
    const keys = [
      ...new Set(
        list.flatMap((item) =>
          getItemColors(item).map((color) =>
            color.id === 'custom' ? `custom:${color.label || ''}` : color.id,
          ),
        ),
      ),
    ];
    const achromatic = new Set(['black', 'white', 'grey']);
    const monochrome = keys.length === 1 || keys.every((key) => achromatic.has(key));
    return monochrome ? 'Монохромная гамма' : 'Спокойная нейтральная база';
  }

  if (coloredItems.length === 1) return 'Нейтральная база с ярким акцентом';

  const tones = new Set(
    coloredItems.flatMap((item) => getItemTones(item)).filter((tone) => tone !== 'neutral'),
  );
  return tones.size <= 1 ? 'Яркое гармоничное сочетание' : 'Смелый цветовой контраст';
}

function describeOutfit(list, kind) {
  return `${KIND_LABELS[kind] ?? 'комплект'} · ${describePalette(list)} · ${getSeasonsLabel(getOutfitSeasons(list))}`;
}

// Лучшая вещь из пула: приоритет — у только что добавленных вещей,
// затем совместимость по сезону и цвету.
function pickBest(candidates, list, prioritySet) {
  const scored = candidates
    .filter((item) => list.every((other) => isSeasonCompatible(other, item)))
    .map((item) => ({
      item,
      priority: prioritySet.has(item.id) ? 1 : 0,
      score: list.reduce((sum, other) => sum + PAIR_SCORE[getColorRelation(other, item).level], 0),
    }))
    .sort(
      (x, y) =>
        y.priority - x.priority ||
        y.score - x.score ||
        x.item.name.localeCompare(y.item.name, 'ru'),
    );

  return scored.length > 0 ? scored[0].item : null;
}

// Все сезонно совместимые вещи пула: нужны, чтобы верхняя одежда не терялась —
// тренч и пальто должны попадать в разные комплекты.
function listCompatible(candidates, list, prioritySet) {
  return candidates
    .filter((item) => list.every((other) => isSeasonCompatible(other, item)))
    .map((item) => ({
      item,
      priority: prioritySet.has(item.id) ? 1 : 0,
      score: list.reduce((sum, other) => sum + PAIR_SCORE[getColorRelation(other, item).level], 0),
    }))
    .sort(
      (x, y) =>
        y.priority - x.priority ||
        y.score - x.score ||
        x.item.name.localeCompare(y.item.name, 'ru'),
    )
    .map((entry) => entry.item);
}

function buildVariant(slots, kind, accessories, focus, prioritySet) {
  const list = [slots.foundation, slots.mid, slots.outer, slots.bottom, slots.shoes].filter(Boolean);
  if (!allSeasonsCompatible(list)) return null;

  const accessory = pickBest(accessories, list, prioritySet);
  if (focus?.category === 'accessory' && !accessory) return null;

  const full = accessory ? [...list, accessory] : list;
  if (focus && !full.some((item) => item.id === focus.id)) return null;
  if (getCommonSeasons(full).length === 0) return null;

  return {
    id: full.map((item) => item.id).join('+'),
    kind,
    seasons: getOutfitSeasons(full),
    priority: full.some((item) => prioritySet.has(item.id)),
    slots: {
      foundation: slots.foundation,
      mid: slots.mid ?? null,
      outer: slots.outer ?? null,
      bottom: slots.bottom,
      shoes: slots.shoes,
      accessory,
    },
    score: scoreOutfit(full),
    note: describeOutfit(full, kind),
  };
}

function pushVariant(groups, kind, variant) {
  if (!variant) return;
  if (groups[kind].some((existing) => existing.id === variant.id)) return;
  groups[kind].push(variant);
}

// Комплекты с фокусной вещью (или все, если focusId не задан).
// Собираются четыре вида: со вторым слоем и верхней одеждой, только с верхней
// одеждой, только со вторым слоем, базовый. Виды упорядочиваются для выдачи.
// priorityIds — только что добавленные вещи: комплекты с ними идут первыми.
function collectOutfitCandidates(items, focusId = null, priorityIds = []) {
  const pools = { tops: [], shirts_sweaters: [], outerwear: [], bottom: [], shoes: [], accessory: [] };
  for (const item of items) {
    if (pools[item.category]) pools[item.category].push(item);
  }

  const prioritySet = new Set(priorityIds);
  const focus = focusId ? items.find((item) => item.id === focusId) ?? null : null;
  if (focus && !pools[focus.category]) return [];

  let tops = pools.tops;
  let shirts = pools.shirts_sweaters;
  let outers = pools.outerwear;
  let bottoms = pools.bottom;
  let shoesList = pools.shoes;
  let accessories = pools.accessory;

  if (focus) {
    if (focus.category === 'tops') tops = [focus];
    else if (focus.category === 'shirts_sweaters') shirts = [focus];
    else if (focus.category === 'outerwear') outers = [focus];
    else if (focus.category === 'bottom') bottoms = [focus];
    else if (focus.category === 'shoes') shoesList = [focus];
    else if (focus.category === 'accessory') accessories = [focus];
  }

  const groups = { layered: [], outer: [], mid: [], base: [] };

  const foundations = [
    ...tops.map((item) => ({ item, canLayer: true })),
    ...shirts.map((item) => ({ item, canLayer: false })),
  ];

  for (const { item: foundation, canLayer } of foundations) {
    for (const bottom of bottoms) {
      for (const shoes of shoesList) {
        const coreSlots = { foundation, bottom, shoes };

        pushVariant(groups, 'base', buildVariant(coreSlots, 'base', accessories, focus, prioritySet));

        const mid = canLayer ? pickBest(shirts, [foundation, bottom, shoes], prioritySet) : null;
        const midSlots = mid ? { ...coreSlots, mid } : null;
        if (midSlots) {
          pushVariant(groups, 'mid', buildVariant(midSlots, 'mid', accessories, focus, prioritySet));
        }

        const outerOptions = listCompatible(outers, [foundation, bottom, shoes], prioritySet);
        for (const outerItem of outerOptions) {
          pushVariant(
            groups,
            'outer',
            buildVariant({ ...coreSlots, outer: outerItem }, 'outer', accessories, focus, prioritySet),
          );
        }

        if (midSlots) {
          const midOuterOptions = listCompatible(
            outers,
            [foundation, mid, bottom, shoes],
            prioritySet,
          );
          for (const outerItem of midOuterOptions) {
            pushVariant(
              groups,
              'layered',
              buildVariant({ ...midSlots, outer: outerItem }, 'layered', accessories, focus, prioritySet),
            );
          }
        }
      }
    }
  }

  const order = ['layered', 'outer', 'mid', 'base'];
  for (const kind of order) {
    groups[kind].sort(
      (a, b) => Number(b.priority) - Number(a.priority) || b.score - a.score || a.id.localeCompare(b.id),
    );
  }

  const candidates = [];
  const seen = new Set();
  for (const kind of order) {
    for (const variant of groups[kind]) {
      if (seen.has(variant.id)) continue;
      seen.add(variant.id);
      candidates.push(variant);
    }
  }

  return candidates;
}

export function buildOutfitsWithCandidates(items, focusId = null, priorityIds = [], limit = 4) {
  const candidates = collectOutfitCandidates(items, focusId, priorityIds);
  return {
    outfits: pickDiverseOutfits(candidates, limit),
    candidates,
  };
}

export function buildOutfits(items, focusId = null, priorityIds = [], limit = 4) {
  return buildOutfitsWithCandidates(items, focusId, priorityIds, limit).outfits;
}

// Штрафы за повтор вещей в выдаче: обувь, низ и основа важнее аксессуаров.
const DIVERSITY_WEIGHTS = {
  foundation: 4,
  mid: 3,
  outer: 3,
  bottom: 4,
  shoes: 4,
  accessory: 1,
};
const KIND_REPEAT_PENALTY = 1.5;
const PRIORITY_BONUS = 20;

// Вес «новых» вещей: пока вещь капсулы не встречалась в подборке, комплект
// с ней получает бонус. Верхняя одежда, верх и обувь важнее аксессуаров.
const COVERAGE_WEIGHTS = {
  outerwear: 10,
  shoes: 10,
  tops: 8,
  bottom: 8,
  shirts_sweaters: 7,
  accessory: 4,
};

// Жадно набираем лучшие комплекты, штрафуя повтор уже использованных вещей,
// чтобы в выдаче равномерно участвовали разные кеды/ботинки, верх и низ.
function pickDiverseOutfits(candidates, limit) {
  const usage = new Map();
  const kindUsage = new Map();
  const remaining = [...candidates];
  const picked = [];

  while (picked.length < limit && remaining.length > 0) {
    let bestIndex = 0;
    let bestValue = -Infinity;

    remaining.forEach((variant, index) => {
      let penalty = 0;
      let coverageBonus = 0;

      Object.values(variant.slots).forEach((item) => {
        if (!item) return;

        const used = usage.get(item.id) ?? 0;
        if (used === 0) {
          coverageBonus += COVERAGE_WEIGHTS[item.category] ?? 4;
        }
      });

      Object.entries(variant.slots).forEach(([slot, item]) => {
        if (!item) return;
        penalty += (usage.get(item.id) ?? 0) * (DIVERSITY_WEIGHTS[slot] ?? 2);
      });
      penalty += (kindUsage.get(variant.kind) ?? 0) * KIND_REPEAT_PENALTY;

      const value =
        variant.score + (variant.priority ? PRIORITY_BONUS : 0) + coverageBonus - penalty;

      if (value > bestValue || (value === bestValue && variant.id < remaining[bestIndex].id)) {
        bestValue = value;
        bestIndex = index;
      }
    });

    const [chosen] = remaining.splice(bestIndex, 1);
    Object.values(chosen.slots).forEach((item) => {
      if (!item) return;
      usage.set(item.id, (usage.get(item.id) ?? 0) + 1);
    });
    kindUsage.set(chosen.kind, (kindUsage.get(chosen.kind) ?? 0) + 1);
    picked.push(chosen);
  }

  return picked;
}
