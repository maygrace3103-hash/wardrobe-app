// Бережная обработка фотографий вещей в браузере: File → canvas → компактный
// JPEG или PNG. Автоматического удаления фона нет: если пользователь загрузил
// уже вырезанную вещь с прозрачностью, она сохраняется как PNG; обычные фото
// аккуратно сжимаются до 450×450 px и кодируются в JPEG.

export const IMAGE_MAX_DIMENSION = 450;
export const IMAGE_JPEG_QUALITY = 0.78;
const IMAGE_MIN_JPEG_QUALITY = 0.55;
const IMAGE_QUALITY_STEP = 0.06;
// Data URL длиннее этого значения (~40 КБ полезной нагрузки) пробуем ужать
// повторным кодированием. Обычные фотографии укладываются уже на 0.78.
const IMAGE_TARGET_DATA_URL_LENGTH = 56_000;
// Прозрачный PNG тяжелее JPEG, поэтому держим для него отдельный бюджет.
const IMAGE_PNG_TARGET_LENGTH = 300_000;
const PNG_SCALES = [0.85, 0.72, 0.6, 0.5];

const transparencyCache = new Map();

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения'));
    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    // Signed URL из Supabase Storage — другой origin. CORS нужен, чтобы
    // проверить alpha каналом canvas, не «отравляя» его.
    if (/^https?:/i.test(String(source))) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Не удалось открыть изображение'));
    image.src = source;
  });
}

function fitWithin(width, height, maxDimension) {
  if (width <= 0 || height <= 0) {
    return { width: maxDimension, height: maxDimension };
  }

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasHasTransparency(context, width, height) {
  const { data } = context.getImageData(0, 0, width, height);
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] < 250) return true;
  }
  return false;
}

function encodePngWithinLimit(canvas) {
  let dataUrl = canvas.toDataURL('image/png');
  if (dataUrl.length <= IMAGE_PNG_TARGET_LENGTH) return dataUrl;

  for (const scale of PNG_SCALES) {
    const nextWidth = Math.max(1, Math.round(canvas.width * scale));
    const nextHeight = Math.max(1, Math.round(canvas.height * scale));
    const nextCanvas = createCanvas(nextWidth, nextHeight);
    const context = nextCanvas.getContext('2d');
    if (!context) break;

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, 0, 0, nextWidth, nextHeight);
    dataUrl = nextCanvas.toDataURL('image/png');
    if (dataUrl.length <= IMAGE_PNG_TARGET_LENGTH) break;
  }

  return dataUrl;
}

/**
 * Сжимает фотографию до 450×450 px (с сохранением пропорций).
 * Если на изображении есть прозрачность, возвращает PNG с прозрачным фоном;
 * иначе — компактный JPEG на белой подложке.
 *
 * @param {File} file — файл с MIME-типом image/*
 * @returns {Promise<string>} `data:image/png;base64,...` или `data:image/jpeg;base64,...`
 */
export async function compressImageFile(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new Error('Выберите файл изображения');
  }

  const sourceDataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(sourceDataUrl);
  const { width, height } = fitWithin(
    image.naturalWidth,
    image.naturalHeight,
    IMAGE_MAX_DIMENSION,
  );

  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Браузер не поддерживает обработку изображений');

  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  if (canvasHasTransparency(context, width, height)) {
    return encodePngWithinLimit(canvas);
  }

  // Непрозрачное фото переводим на белую подложку, чтобы JPEG не чернил фон.
  const jpegCanvas = createCanvas(width, height);
  const jpegContext = jpegCanvas.getContext('2d');
  if (!jpegContext) throw new Error('Браузер не поддерживает обработку изображений');

  jpegContext.fillStyle = '#FFFFFF';
  jpegContext.fillRect(0, 0, width, height);
  jpegContext.imageSmoothingEnabled = true;
  jpegContext.imageSmoothingQuality = 'high';
  jpegContext.drawImage(canvas, 0, 0);

  let quality = IMAGE_JPEG_QUALITY;
  let dataUrl = jpegCanvas.toDataURL('image/jpeg', quality);

  while (
    dataUrl.length > IMAGE_TARGET_DATA_URL_LENGTH &&
    quality > IMAGE_MIN_JPEG_QUALITY
  ) {
    quality = Math.max(IMAGE_MIN_JPEG_QUALITY, quality - IMAGE_QUALITY_STEP);
    dataUrl = jpegCanvas.toDataURL('image/jpeg', quality);
  }

  return dataUrl;
}

/**
 * Проверяет, есть ли у изображения прозрачные пиксели. Нужна конструктору,
 * чтобы отличать вырезанную PNG-вещь от обычного фото: у первой тень идёт
 * по контуру, у второго — аккуратное скругление и мягкая прямоугольная тень.
 *
 * @param {string} source — data-URL изображения
 * @returns {Promise<boolean>}
 */
export function imageHasTransparency(source) {
  if (!source) return Promise.resolve(false);
  if (transparencyCache.has(source)) return transparencyCache.get(source);

  const promise = (async () => {
    const image = await loadImage(source);
    const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, 96);
    const canvas = createCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return false;

    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return canvasHasTransparency(context, width, height);
  })().catch(() => false);

  transparencyCache.set(source, promise);
  return promise;
}
