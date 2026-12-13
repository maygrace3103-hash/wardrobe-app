// Локальный «AI-стилист» без внешних API.
//
// Модуль детерминированный и чистый: получает собранный вручную лукбук и
// возвращает индекс сочетаемости, палитру, сезоны, недостающие слои,
// рекомендацию и подсказку «куда пойти». Никаких сетевых запросов и ключей.

import {
  getCommonSeasons,
  getItemColors,
  getItemSeasons,
  getItemTones,
  getSeasonsLabel,
} from '../data/meta.js';
import { getColorRelation, isSeasonCompatible } from '../outfitEngine.js';
import {
  LOOKBOOK_SLOTS,
  REQUIRED_LOOKBOOK_SLOT_IDS,
  getLookbookItems,
  getLookbookSlotItemIds,
} from './lookbook.js';

const NEUTRAL_COLOR_IDS = new Set(['black', 'white', 'grey', 'beige', 'navy', 'brown']);

// Те же корни, что в движке сочетаемости: собственные нейтральные цвета
// (молочный, графит, тауп, деним) не должны считаться ярким акцентом.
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

const COLOR_LEVEL_SCORE = {
  neutral: 1,
  match: 1,
  contrast: 0.62,
};

const SLOT_ADD_HINTS = {
  top: 'топ, рубашку или свитер',
  layer: 'верхнюю одежду',
  bottom: 'брюки, джинсы или юбку',
  shoes: 'обувь',
  accessory: 'аксессуар',
};

function normalizeName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]/g, '');
}

function colorEntryIsNeutral(entry) {
  if (entry.id !== 'custom') return NEUTRAL_COLOR_IDS.has(entry.id);

  const normalized = normalizeName(entry.label);
  if (!normalized) return entry.tone === 'neutral';
  if (NEUTRAL_CUSTOM_ROOTS.some((root) => normalized.includes(root))) return true;
  return entry.tone === 'neutral';
}

function itemIsNeutral(item) {
  return getItemColors(item).every(colorEntryIsNeutral);
}

function describePalette(items) {
  const coloredItems = items.filter((item) => !itemIsNeutral(item));

  if (coloredItems.length === 0) {
    const keys = [
      ...new Set(
        items.flatMap((item) =>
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
    coloredItems
      .flatMap((item) => getItemTones(item))
      .filter((tone) => tone !== 'neutral'),
  );
  return tones.size <= 1 ? 'Яркое гармоничное сочетание' : 'Смелый цветовой контраст';
}

function collectPalette(items) {
  const seen = new Set();
  const palette = [];

  items.forEach((item) => {
    getItemColors(item).forEach((color) => {
      const key = `${color.id}:${color.label}:${color.hex}`;
      if (seen.has(key)) return;
      seen.add(key);
      palette.push({
        id: color.id,
        label: color.label,
        hex: color.hex,
        tone: color.tone,
      });
    });
  });

  return palette.slice(0, 7);
}

function pairScore(items, scoreFn) {
  if (items.length < 2) return null;

  let total = 0;
  let count = 0;
  for (let index = 0; index < items.length; index += 1) {
    for (let next = index + 1; next < items.length; next += 1) {
      total += scoreFn(items[index], items[next]);
      count += 1;
    }
  }

  return count > 0 ? total / count : null;
}

function joinRu(labels) {
  if (labels.length <= 1) return labels[0] ?? '';
  if (labels.length === 2) return `${labels[0]} и ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} и ${labels.at(-1)}`;
}

function getSlotLabel(slotId) {
  return LOOKBOOK_SLOTS.find((slot) => slot.id === slotId)?.shortLabel ?? slotId;
}

function hasCoolSeason(items, commonSeasons) {
  const cool = ['autumn', 'winter'];
  if (commonSeasons.length === 4) return false;
  if (commonSeasons.length > 0) {
    return commonSeasons.some((season) => cool.includes(season));
  }
  return items.some((item) =>
    getItemSeasons(item).some((season) => cool.includes(season)),
  );
}

function buildRecommendation({
  items,
  look,
  missingRequired,
  missingSlots,
  commonSeasons,
}) {
  const parts = [];

  if (missingRequired.length > 0) {
    const labels = missingRequired.map((slot) => getSlotLabel(slot.id));
    const hints = missingRequired.map((slot) => SLOT_ADD_HINTS[slot.id]);
    parts.push(`Не хватает: ${joinRu(labels)}. Добавьте ${joinRu(hints)}.`);
  } else {
    parts.push('База собрана: верх, низ и обувь на месте.');
  }

  const missingIds = new Set(missingSlots.map((slot) => slot.id));

  if (missingIds.has('layer')) {
    parts.push(
      hasCoolSeason(items, commonSeasons)
        ? 'Для прохладного сезона добавьте верхнюю одежду — жакет, тренч или пальто.'
        : 'Верхняя одежда добавит образу глубины, если погода изменится.',
    );
  }

  if (missingIds.has('accessory') && missingRequired.length === 0) {
    parts.push(
      'Финальный штрих — аксессуар: ремень, сумка или шарф поддержат палитру.',
    );
  }

  if (missingRequired.length === 0 && missingIds.size === 0) {
    parts.push('Образ полный и сбалансированный — осталось только выбрать повод.');
  }

  return parts.slice(0, 3).join(' ');
}

function inferOccasion(items, look, commonSeasons) {
  const names = items.map((item) => normalizeName(item.name)).join(' ');

  const sporty = /кроссов|кед|сникер|джоггер|худи|свитшот|спорт/.test(names);
  const formal = /лофер|туфл|шпильк|каблук|брог|оксфорд|балетк|костюм/.test(names);
  const hasLayer = getLookbookSlotItemIds(look, 'layer').length > 0;
  const hasAccessory = getLookbookSlotItemIds(look, 'accessory').length > 0;
  const cool = hasCoolSeason(items, commonSeasons);

  if (hasLayer && hasAccessory && formal) {
    return {
      title: 'Куда пойти',
      text: 'Офис, галерея, обед или ужин в городе — образ выглядит собранно.',
    };
  }

  if (sporty) {
    return {
      title: 'Куда пойти',
      text: 'Прогулка по городу, кофе с друзьями или выходные без дресс-кода.',
    };
  }

  if (formal || hasLayer) {
    return {
      title: 'Куда пойти',
      text: cool
        ? 'Город, офис или ужин в прохладный вечер — верхняя одежда держит образ.'
        : 'Офис, встреча или обед в городе — спокойный собранный комплект.',
    };
  }

  if (commonSeasons.includes('summer') && commonSeasons.length < 4) {
    return {
      title: 'Куда пойти',
      text: 'Летняя прогулка, пикник или поездка на выходные.',
    };
  }

  return {
    title: 'Куда пойти',
    text: 'Повседневная встреча, кофе или прогулка по городу.',
  };
}

// Основной разбор собранного на доске образа. Все числа считаются локально.
export function analyzeLookbook(look, items) {
  const entries = getLookbookItems(look, items);
  const presentItems = entries.map((entry) => entry.item);
  const count = presentItems.length;

  if (count === 0) {
    return {
      empty: true,
      count: 0,
      index: 0,
      indexLabel: 'Холст пока пуст',
      palette: [],
      paletteLabel: '',
      seasons: [],
      seasonLabel: '',
      seasonNote: '',
      presentSlots: [],
      missingSlots: LOOKBOOK_SLOTS,
      missingRequired: LOOKBOOK_SLOTS.filter((slot) =>
        REQUIRED_LOOKBOOK_SLOT_IDS.includes(slot.id),
      ),
      breakdown: [],
      recommendation:
        'Добавьте вещи на холст из списка или перенесите готовую капсулу — стилист оценит палитру, сезон и полноту слоёв.',
      occasion: null,
    };
  }

  const colorPairScore = pairScore(
    presentItems,
    (left, right) => COLOR_LEVEL_SCORE[getColorRelation(left, right).level] ?? 0.6,
  );
  const seasonPairScore = pairScore(
    presentItems,
    (left, right) => (isSeasonCompatible(left, right) ? 1 : 0),
  );

  const colorScore = colorPairScore ?? 0.72;
  const seasonScore = seasonPairScore ?? 0.78;
  const coreCount = REQUIRED_LOOKBOOK_SLOT_IDS.filter(
    (slotId) => getLookbookSlotItemIds(look, slotId).length > 0,
  ).length;
  const completeness =
    (coreCount / REQUIRED_LOOKBOOK_SLOT_IDS.length) * 0.82 +
    (getLookbookSlotItemIds(look, 'layer').length > 0 ? 0.11 : 0) +
    (getLookbookSlotItemIds(look, 'accessory').length > 0 ? 0.07 : 0);

  const index = Math.max(
    0,
    Math.min(
      100,
      Math.round((colorScore * 0.42 + seasonScore * 0.28 + completeness * 0.3) * 100),
    ),
  );

  const indexLabel =
    index >= 88
      ? 'Отличная сочетаемость'
      : index >= 72
        ? 'Гармоничный образ'
        : index >= 52
          ? 'Хорошая база'
          : 'Нужно доработать';

  const commonSeasons = getCommonSeasons(presentItems);
  const seasonUnion = [
    ...new Set(presentItems.flatMap((item) => getItemSeasons(item))),
  ];
  const seasonLabel =
    commonSeasons.length > 0
      ? getSeasonsLabel(commonSeasons)
      : `${getSeasonsLabel(seasonUnion)} · сезоны не пересекаются`;
  const seasonNote =
    commonSeasons.length > 0
      ? 'Все вещи пересекаются хотя бы по одному сезону.'
      : 'У вещей нет общего сезона — образ лучше разбавить вещью внесезон или заменить одну из них.';

  const missingSlots = LOOKBOOK_SLOTS.filter(
    (slot) => getLookbookSlotItemIds(look, slot.id).length === 0,
  );
  const missingRequired = missingSlots.filter((slot) =>
    REQUIRED_LOOKBOOK_SLOT_IDS.includes(slot.id),
  );
  const palette = collectPalette(presentItems);
  const paletteLabel = describePalette(presentItems);

  return {
    empty: false,
    count,
    index,
    indexLabel,
    palette,
    paletteLabel,
    seasons: commonSeasons.length > 0 ? commonSeasons : seasonUnion,
    seasonLabel,
    seasonNote,
    presentSlots: entries,
    missingSlots,
    missingRequired,
    breakdown: [
      { id: 'color', label: 'Цвет', value: Math.round(colorScore * 100) },
      { id: 'season', label: 'Сезон', value: Math.round(seasonScore * 100) },
      { id: 'layers', label: 'Слои', value: Math.round(completeness * 100) },
    ],
    recommendation: buildRecommendation({
      items: presentItems,
      look,
      missingRequired,
      missingSlots,
      commonSeasons,
    }),
    occasion: inferOccasion(presentItems, look, commonSeasons),
  };
}
