// Справочники приложения: категории, сезоны и палитра цветов.
// Тон цвета нужен движку сочетаемости: neutral / warm / cool.
//
// Шесть «магазинных» категорий: топы, рубашки/свитеры, верхняя одежда,
// низ, обувь, аксессуары.

export const CATEGORIES = [
  { id: 'tops', label: 'Футболки и топы' },
  { id: 'shirts_sweaters', label: 'Рубашки, свитеры и худи' },
  { id: 'outerwear', label: 'Жакеты и верхняя одежда' },
  { id: 'bottom', label: 'Брюки, джинсы и юбки' },
  { id: 'shoes', label: 'Обувь' },
  { id: 'accessory', label: 'Аксессуары' },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const SEASONS = [
  { id: 'winter', label: 'Зима' },
  { id: 'spring', label: 'Весна' },
  { id: 'summer', label: 'Лето' },
  { id: 'autumn', label: 'Осень' },
  { id: 'all', label: 'Внесезон' },
];

const SEASON_FORM_ORDER = ['spring', 'summer', 'autumn', 'winter'];
export const CONCRETE_SEASONS = SEASON_FORM_ORDER.map((id) =>
  SEASONS.find((season) => season.id === id),
);
export const CONCRETE_SEASON_IDS = CONCRETE_SEASONS.map((season) => season.id);

export const SEASON_MAP = Object.fromEntries(SEASONS.map((s) => [s.id, s]));

export const COLORS = [
  { id: 'black', label: 'Чёрный', hex: '#1f1f1f', tone: 'neutral' },
  { id: 'white', label: 'Белый', hex: '#f4f2ee', tone: 'neutral' },
  { id: 'grey', label: 'Серый', hex: '#9aa0a6', tone: 'neutral' },
  { id: 'beige', label: 'Бежевый', hex: '#d9c3a5', tone: 'neutral' },
  { id: 'navy', label: 'Тёмно-синий', hex: '#2b3a55', tone: 'neutral' },
  { id: 'brown', label: 'Коричневый', hex: '#7b5231', tone: 'warm' },
  { id: 'red', label: 'Красный', hex: '#b3342f', tone: 'warm' },
  { id: 'yellow', label: 'Жёлтый', hex: '#d9b64a', tone: 'warm' },
  { id: 'green', label: 'Зелёный', hex: '#4f6b4a', tone: 'cool' },
  { id: 'blue', label: 'Голубой', hex: '#7fa7c9', tone: 'cool' },
];

export const COLOR_MAP = Object.fromEntries(COLORS.map((c) => [c.id, c]));

// Значение селекта цвета для «свой цвет».
export const CUSTOM_COLOR_ID = 'custom';

// Запасной цвет по температуре — для старых вещей без hue/style.
export const TONE_HEX = {
  neutral: '#8E8D8A',
  warm: '#C88A55',
  cool: '#6B8CAE',
};

// --- Свой цвет: оттенок на ползунке + один из четырёх пресетов плоскости ------
// Ползунок задаёт только hue, кнопки меняют только saturation и lightness.

export const CUSTOM_COLOR_PRESETS = {
  pastel: { label: 'Пастельный', s: 55, l: 78 },
  bright: { label: 'Яркий', s: 75, l: 52 },
  dark: { label: 'Тёмный', s: 65, l: 28 },
  muted: { label: 'Приглушённый / Серый', s: 12, l: 55 },
};

export const CUSTOM_COLOR_STYLES = [
  { id: 'pastel', label: 'Пастельный' },
  { id: 'bright', label: 'Яркий' },
  { id: 'dark', label: 'Тёмный' },
  { id: 'muted', label: 'Приглушённый / Серый' },
];

export const DEFAULT_CUSTOM_COLOR = {
  name: '',
  hue: 20,
  style: 'bright',
};

export function getColor(colorId) {
  return COLOR_MAP[colorId] ?? COLORS[0];
}

// --- Словарь названий: подсказывает оттенок, пресет и температуру ------------

const CUSTOM_COLOR_DICTIONARY = [
  { roots: ['салат', 'лайм'], hue: 95, style: 'bright', tone: 'neutral' },
  { roots: ['мят', 'ментол'], hue: 160, style: 'pastel', tone: 'cool' },
  { roots: ['изумруд', 'малахит'], hue: 146, style: 'dark', tone: 'cool' },
  { roots: ['олив', 'хаки'], hue: 75, style: 'dark', tone: 'warm' },
  { roots: ['зелен'], hue: 122, style: 'bright', tone: 'neutral' },
  { roots: ['лаванд', 'сирен'], hue: 267, style: 'pastel', tone: 'cool' },
  { roots: ['фиолет', 'баклажан', 'сливов'], hue: 275, style: 'dark', tone: 'cool' },
  { roots: ['бургунди', 'бордо', 'вишн', 'марсал', 'винн'], hue: 345, style: 'dark', tone: 'warm' },
  { roots: ['пудр', 'пыльн', 'нежнороз'], hue: 350, style: 'pastel', tone: 'neutral' },
  { roots: ['розов', 'фукси', 'малин'], hue: 330, style: 'bright', tone: 'warm' },
  { roots: ['коралл', 'лосос', 'персик'], hue: 16, style: 'pastel', tone: 'warm' },
  { roots: ['оранж', 'терракот', 'рыж', 'кирпич'], hue: 24, style: 'bright', tone: 'warm' },
  { roots: ['горчич', 'охр'], hue: 43, style: 'dark', tone: 'warm' },
  { roots: ['желт', 'лимон'], hue: 50, style: 'bright', tone: 'warm' },
  { roots: ['бирюз', 'тиффани'], hue: 177, style: 'bright', tone: 'cool' },
  { roots: ['голуб', 'небес', 'джинс'], hue: 210, style: 'pastel', tone: 'cool' },
  { roots: ['син', 'индиго', 'электрик', 'кобальт'], hue: 225, style: 'dark', tone: 'cool' },
  { roots: ['шоколад', 'кофей', 'каштан', 'карамел'], hue: 25, style: 'dark', tone: 'warm' },
  { roots: ['тауп'], hue: 30, style: 'muted', tone: 'neutral' },
  { roots: ['крем', 'молоч', 'молок', 'сливоч', 'айвори', 'слонов'], hue: 45, style: 'pastel', tone: 'neutral' },
  { roots: ['графит', 'антрацит', 'мокр'], hue: 220, style: 'muted', tone: 'cool' },
  { roots: ['серебр', 'металл'], hue: 210, style: 'muted', tone: 'neutral' },
  { roots: ['золот'], hue: 45, style: 'bright', tone: 'warm' },
];

function normalizeColorName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]/g, '');
}

// Подсказка по названию: оттенок, пресет и температура. null — словарь не узнал.
export function findCustomColorPreset(name) {
  const normalized = normalizeColorName(name);
  if (!normalized) return null;

  const rule = CUSTOM_COLOR_DICTIONARY.find((entry) =>
    entry.roots.some((root) => normalized.includes(normalizeColorName(root))),
  );

  if (!rule) return null;
  return { hue: rule.hue, style: rule.style, tone: rule.tone };
}

// --- HSL → HEX ---------------------------------------------------------------

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function hslToHex(h, s, l) {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = ((((h % 360) + 360) % 360) / 60);
  const x = c * (1 - Math.abs((hp % 2) - 1));

  let rgb;
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];

  const m = ln - c / 2;
  const toHex = (value) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

// Цвет кружка для пары «оттенок + пресет». Старое значение 'achromatic'
// поддерживаем как синоним 'muted', чтобы сохранённые вещи не потеряли цвет.
export function customColorHex(hue, style = 'bright') {
  const key = style === 'achromatic' ? 'muted' : style;
  const preset = CUSTOM_COLOR_PRESETS[key] ?? CUSTOM_COLOR_PRESETS.bright;
  return hslToHex(Number(hue) || 0, preset.s, preset.l);
}

// Температура цвета определяется автоматически — пользователю не нужно
// выбирать её вручную. Приглушённый пресет всегда нейтральный, иначе смотрим
// на сектор оттенка: тёплая часть спектра (красный–жёлтый, розовый) и
// холодная (голубой–синий–фиолетовый), между ними — нейтральные оттенки.
export function toneFromColor(hue, style = 'bright') {
  if (style === 'muted' || style === 'achromatic') return 'neutral';

  const h = (((Number(hue) || 0) % 360) + 360) % 360;
  if (h < 75 || h >= 315) return 'warm';
  if (h >= 150 && h < 285) return 'cool';
  return 'neutral';
}

// Цвет по одному названию — для старых сохранённых вещей без hue/style.
export function resolveCustomColorHex(name, tone = 'neutral') {
  const preset = findCustomColorPreset(name);
  if (preset) return customColorHex(preset.hue, preset.style);
  return TONE_HEX[tone] ?? TONE_HEX.neutral;
}

function getCustomColorEntry(item) {
  if (!item?.customColor) return null;

  const { name, hue, style } = item.customColor;
  const hasExplicitStyle =
    Number.isFinite(hue) &&
    Boolean(style) &&
    (Boolean(CUSTOM_COLOR_PRESETS[style]) || style === 'achromatic');
  const tone = hasExplicitStyle
    ? toneFromColor(hue, style)
    : (item.tone || 'neutral');

  return {
    id: CUSTOM_COLOR_ID,
    label: name || 'Свой цвет',
    tone,
    hex: hasExplicitStyle ? customColorHex(hue, style) : resolveCustomColorHex(name, tone),
  };
}

// Все цвета вещи. Новые записи хранят массив colors, старые — один color.
export function getItemColors(item) {
  if (!item) return [];

  const ids = Array.isArray(item.colors)
    ? item.colors
    : item.color
      ? [item.color]
      : [];
  const result = [];
  const seen = new Set();

  ids.forEach((colorId) => {
    if (seen.has(colorId)) return;
    seen.add(colorId);

    if (colorId === CUSTOM_COLOR_ID) {
      const custom = getCustomColorEntry(item);
      if (custom) result.push(custom);
      return;
    }

    if (COLOR_MAP[colorId]) result.push(COLOR_MAP[colorId]);
  });

  if (result.length > 0) return result;

  const custom = getCustomColorEntry(item);
  if (custom) return [custom];

  return [getColor('white')];
}

// Первый цвет — для компактных мест, где исторически показывался один кружок.
export function getItemColor(item) {
  return getItemColors(item)[0] ?? getColor('white');
}

// Фото вещи. Новые записи хранят сжатый data-URL в imageDataUrl; photo
// поддерживаем для вещей, сохранённых до этапа загрузки фотографий.
export function getItemImage(item) {
  if (!item) return null;

  if (typeof item.imageDataUrl === 'string' && item.imageDataUrl) {
    return item.imageDataUrl;
  }

  if (typeof item.photo === 'string' && item.photo) {
    return item.photo;
  }

  return null;
}

export function getItemColorsLabel(item) {
  return getItemColors(item)
    .map((color) => color.label)
    .join(', ');
}

export function getItemTones(item) {
  return [...new Set(getItemColors(item).map((color) => color.tone))];
}

function orderSeasons(ids) {
  return [...new Set(ids)]
    .filter((id) => id !== 'all' && SEASON_MAP[id])
    .sort((left, right) => CONCRETE_SEASON_IDS.indexOf(left) - CONCRETE_SEASON_IDS.indexOf(right));
}

// Все сезоны вещи. Старое season: "all" превращается в четыре сезона.
export function getItemSeasons(item) {
  const raw = Array.isArray(item?.seasons)
    ? item.seasons
    : item?.season
      ? [item.season]
      : [];

  const expanded = raw.flatMap((seasonId) =>
    seasonId === 'all' ? CONCRETE_SEASON_IDS : [seasonId],
  );
  const ordered = orderSeasons(expanded);

  return ordered.length > 0 ? ordered : [...CONCRETE_SEASON_IDS];
}

export function isAllSeasons(seasonIds) {
  const unique = new Set(seasonIds);
  return CONCRETE_SEASON_IDS.every((id) => unique.has(id));
}

export function getSeasonsLabel(seasonIds) {
  const ordered = orderSeasons(Array.isArray(seasonIds) ? seasonIds : []);
  if (ordered.length === 0 || isAllSeasons(ordered)) return getSeasonLabel('all');
  return ordered.map((id) => getSeasonLabel(id)).join(', ');
}

export function getItemSeasonsLabel(item) {
  return getSeasonsLabel(getItemSeasons(item));
}

export function seasonsOverlap(left, right) {
  const rightSet = new Set(right);
  return left.some((seasonId) => rightSet.has(seasonId));
}

// Общие сезоны набора вещей — пересечение их массивов seasons.
export function getCommonSeasons(items) {
  const lists = items.filter(Boolean).map((item) => getItemSeasons(item));
  if (lists.length === 0) return [];

  return lists.reduce((common, seasons) => {
    const seasonSet = new Set(seasons);
    return common.filter((seasonId) => seasonSet.has(seasonId));
  }, lists[0]);
}

// Нормализация для чтения старых записей localStorage и seed.
export function normalizeItemSeasons(raw) {
  const source = Array.isArray(raw?.seasons)
    ? raw.seasons
    : raw?.season
      ? [raw.season]
      : [];
  const expanded = source.flatMap((seasonId) =>
    seasonId === 'all' ? CONCRETE_SEASON_IDS : [seasonId],
  );
  const ordered = orderSeasons(expanded);
  return ordered.length > 0 ? ordered : [...CONCRETE_SEASON_IDS];
}

export function normalizeItemColors(raw) {
  const source = Array.isArray(raw?.colors)
    ? raw.colors
    : raw?.color
      ? [raw.color]
      : [];
  const unique = [...new Set(source)].filter(
    (colorId) => colorId === CUSTOM_COLOR_ID || Boolean(COLOR_MAP[colorId]),
  );
  const hasCustom = unique.includes(CUSTOM_COLOR_ID) && Boolean(raw?.customColor);
  const withoutCustom = unique.filter((colorId) => colorId !== CUSTOM_COLOR_ID);
  const result = hasCustom ? [...withoutCustom, CUSTOM_COLOR_ID] : withoutCustom;

  return result.length > 0 ? result : ['white'];
}

export function getCategoryLabel(categoryId) {
  return CATEGORY_MAP[categoryId]?.label ?? categoryId;
}

export function getSeasonLabel(seasonId) {
  return SEASON_MAP[seasonId]?.label ?? seasonId;
}
