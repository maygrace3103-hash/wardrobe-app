// Бережная обработка фотографий вещей в браузере: File → canvas → компактный
// JPEG или PNG. Всё выполняется локально: без fetch, WASM и воркеров, поэтому
// CSP из index.html не нарушается.
//
// Если у фото ровный светлый фон по краям, его можно автоматически убрать
// flood-fill-ом по цветовому порогу и сохранить PNG с прозрачностью. Сложный
// фон не трогаем: пользователь снимает галочку в форме и получает обычное фото.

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

// Порог удаления фона подобран для студийных белых/светло-серых фонов:
// края должны быть однородными, а цвет фона — достаточно светлым.
export const BACKGROUND_CORE_DISTANCE = 28;
export const BACKGROUND_EDGE_DISTANCE = 64;
export const BACKGROUND_MIN_LUMINANCE = 110;
export const BACKGROUND_MAX_BORDER_DEVIATION = 26;
export const BACKGROUND_MIN_RATIO = 0.02;
// Не делаем полностью прозрачным почти однотонное изображение: это, скорее
// всего, не вещь на фоне, а случайный кадр или неудачное фото.
export const BACKGROUND_MAX_RATIO = 0.97;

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

function pixelLuminance(red, green, blue) {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function colorDistance(red, green, blue, target) {
  const deltaRed = red - target.red;
  const deltaGreen = green - target.green;
  const deltaBlue = blue - target.blue;
  return Math.sqrt(
    deltaRed * deltaRed + deltaGreen * deltaGreen + deltaBlue * deltaBlue,
  );
}

function borderBand(width, height) {
  return Math.max(1, Math.min(2, Math.floor(Math.min(width, height) / 10)));
}

function isBorderPixel(x, y, width, height, band) {
  return x < band || y < band || x >= width - band || y >= height - band;
}

/**
 * Проверяет, похожи ли края изображения на однородный светлый фон.
 * Возвращает средний цвет и ширину рамки либо `{ ok: false }`.
 *
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} imageData
 * @returns {{ ok: boolean, average?: { red: number, green: number, blue: number }, band?: number }}
 */
export function analyzeUniformBackground(imageData) {
  const { data, width, height } = imageData;

  if (!data || width < 3 || height < 3) return { ok: false };

  const band = borderBand(width, height);
  let count = 0;
  let sumRed = 0;
  let sumGreen = 0;
  let sumBlue = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isBorderPixel(x, y, width, height, band)) continue;

      const offset = (y * width + x) * 4;
      sumRed += data[offset];
      sumGreen += data[offset + 1];
      sumBlue += data[offset + 2];
      count += 1;
    }
  }

  if (count === 0) return { ok: false };

  const average = {
    red: sumRed / count,
    green: sumGreen / count,
    blue: sumBlue / count,
  };
  const averageLuminance = pixelLuminance(
    average.red,
    average.green,
    average.blue,
  );

  // Тёмный фон не трогаем: иначе на фото с тёмной одеждой можно съесть вещь.
  if (averageLuminance < BACKGROUND_MIN_LUMINANCE) return { ok: false };

  let totalDeviation = 0;
  let closePixels = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isBorderPixel(x, y, width, height, band)) continue;

      const offset = (y * width + x) * 4;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      totalDeviation +=
        (Math.abs(red - average.red) +
          Math.abs(green - average.green) +
          Math.abs(blue - average.blue)) /
        3;

      if (colorDistance(red, green, blue, average) <= BACKGROUND_EDGE_DISTANCE) {
        closePixels += 1;
      }
    }
  }

  const meanDeviation = totalDeviation / count;
  if (
    meanDeviation > BACKGROUND_MAX_BORDER_DEVIATION ||
    closePixels / count < 0.7
  ) {
    return { ok: false };
  }

  return { ok: true, average, band };
}

/**
 * Удаляет однородный светлый фон, связанный с краями изображения, и делает
 * края мягкими по цветовому расстоянию до среднего цвета фона.
 *
 * Это чистая функция над ImageData: она не трогает DOM и легко тестируется.
 * Возвращает новый массив пикселей только при успешном удалении; иначе
 * исходные данные остаются без изменений.
 *
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} imageData
 * @returns {{ removed: boolean, data: Uint8ClampedArray, backgroundRatio: number }}
 */
export function removeUniformBackground(imageData) {
  const analysis = analyzeUniformBackground(imageData);
  if (!analysis.ok) {
    return {
      removed: false,
      data: imageData.data,
      backgroundRatio: 0,
    };
  }

  const { data, width, height } = imageData;
  const total = width * height;
  const visited = new Uint8Array(total);
  const background = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // В очередь попадают только пиксели, близкие к среднему цвету рамки.
  // Поэтому тёмная или контрастная вещь, касающаяся края, не выедается.
  const pushIfBackground = (index) => {
    if (visited[index]) return;

    const offset = index * 4;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    if (
      colorDistance(red, green, blue, analysis.average) >
      BACKGROUND_EDGE_DISTANCE
    ) {
      return;
    }

    visited[index] = 1;
    queue[tail] = index;
    tail += 1;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isBorderPixel(x, y, width, height, analysis.band)) continue;
      pushIfBackground(y * width + x);
    }
  }

  while (head < tail) {
    const index = queue[head];
    head += 1;
    const offset = index * 4;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];

    if (
      colorDistance(red, green, blue, analysis.average) >
      BACKGROUND_EDGE_DISTANCE
    ) {
      continue;
    }

    background[index] = 1;

    const x = index % width;
    const y = (index - x) / width;

    if (x > 0) pushIfBackground(index - 1);
    if (x < width - 1) pushIfBackground(index + 1);
    if (y > 0) pushIfBackground(index - width);
    if (y < height - 1) pushIfBackground(index + width);
  }

  let backgroundCount = 0;
  for (let index = 0; index < total; index += 1) {
    backgroundCount += background[index];
  }

  const backgroundRatio = backgroundCount / total;
  if (
    backgroundRatio < BACKGROUND_MIN_RATIO ||
    backgroundRatio > BACKGROUND_MAX_RATIO
  ) {
    return {
      removed: false,
      data: imageData.data,
      backgroundRatio,
    };
  }

  const nextData = new Uint8ClampedArray(data);

  for (let index = 0; index < total; index += 1) {
    if (!background[index]) continue;

    const offset = index * 4;
    const distance = colorDistance(
      data[offset],
      data[offset + 1],
      data[offset + 2],
      analysis.average,
    );
    const normalized = Math.min(
      1,
      Math.max(
        0,
        (distance - BACKGROUND_CORE_DISTANCE) /
          (BACKGROUND_EDGE_DISTANCE - BACKGROUND_CORE_DISTANCE),
      ),
    );
    // Smoothstep даёт мягкий край вместо резкой пилы.
    const smooth = normalized * normalized * (3 - 2 * normalized);
    const alpha = Math.round(smooth * 255);
    nextData[offset + 3] = Math.min(nextData[offset + 3], alpha);
  }

  return {
    removed: true,
    data: nextData,
    backgroundRatio,
  };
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
 * Если на изображении уже есть прозрачность, возвращает PNG с прозрачным
 * фоном. При `removeBackground` пробует убрать однородный светлый фон по
 * краям и вернуть PNG; если фон сложный, аккуратно откатывается к JPEG.
 *
 * @param {File} file — файл с MIME-типом image/*
 * @param {{ removeBackground?: boolean }} options
 * @returns {Promise<string>} `data:image/png;base64,...` или `data:image/jpeg;base64,...`
 */
export async function compressImageFile(
  file,
  { removeBackground = true } = {},
) {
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

  if (removeBackground) {
    try {
      const imageData = context.getImageData(0, 0, width, height);
      const cleaned = removeUniformBackground(imageData);

      if (cleaned.removed) {
        const cleanedImageData = context.createImageData(width, height);
        cleanedImageData.data.set(cleaned.data);
        context.putImageData(cleanedImageData, 0, 0);
        return encodePngWithinLimit(canvas);
      }
    } catch (backgroundError) {
      // Например, если браузер не дал прочитать canvas. Просто оставляем
      // исходное фото: загрузка вещи не должна падать из-за вырезки.
      console.warn('Не удалось автоматически удалить фон:', backgroundError);
    }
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
