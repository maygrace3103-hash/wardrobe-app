import { describe, expect, it } from 'vitest';

import {
  analyzeUniformBackground,
  removeUniformBackground,
} from './imageUtils.js';

function createImage(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    data[offset] = color[0];
    data[offset + 1] = color[1];
    data[offset + 2] = color[2];
    data[offset + 3] = 255;
  }
  return { data, width, height };
}

function fillRect(image, x, y, width, height, color) {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      const offset = (row * image.width + column) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
      image.data[offset + 3] = 255;
    }
  }
}

function setPixel(image, x, y, color) {
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}

function alphaAt(data, width, x, y) {
  return data[(y * width + x) * 4 + 3];
}

describe('imageUtils: удаление однотонного фона', () => {
  it('распознаёт ровный светлый фон по краям', () => {
    const image = createImage(20, 20, [242, 242, 242]);

    expect(analyzeUniformBackground(image).ok).toBe(true);
  });

  it('делает фон прозрачным, а вещь оставляет непрозрачной', () => {
    const image = createImage(20, 20, [242, 242, 242]);
    fillRect(image, 7, 7, 6, 6, [210, 40, 70]);

    const result = removeUniformBackground(image);

    expect(result.removed).toBe(true);
    expect(result.backgroundRatio).toBeGreaterThan(0.5);
    expect(alphaAt(result.data, 20, 0, 0)).toBe(0);
    expect(alphaAt(result.data, 20, 10, 10)).toBe(255);
    expect([
      result.data[(10 * 20 + 10) * 4],
      result.data[(10 * 20 + 10) * 4 + 1],
      result.data[(10 * 20 + 10) * 4 + 2],
    ]).toEqual([210, 40, 70]);
  });

  it('смягчает край фона, а не делает резкую пилу', () => {
    const image = createImage(20, 20, [242, 242, 242]);
    setPixel(image, 0, 0, [218, 218, 218]);
    fillRect(image, 7, 7, 6, 6, [210, 40, 70]);

    const result = removeUniformBackground(image);
    const edgeAlpha = alphaAt(result.data, 20, 0, 0);

    expect(result.removed).toBe(true);
    expect(edgeAlpha).toBeGreaterThan(0);
    expect(edgeAlpha).toBeLessThan(255);
  });

  it('не удаляет пёстрый фон', () => {
    const image = createImage(20, 20, [242, 242, 242]);
    for (let x = 0; x < 20; x += 2) {
      setPixel(image, x, 0, [30, 30, 30]);
      setPixel(image, x, 19, [30, 30, 30]);
    }
    fillRect(image, 7, 7, 6, 6, [210, 40, 70]);

    const result = removeUniformBackground(image);

    expect(result.removed).toBe(false);
    expect(result.data).toBe(image.data);
  });

  it('не удаляет тёмный или полностью однотонный кадр', () => {
    const dark = createImage(20, 20, [40, 40, 40]);
    const empty = createImage(20, 20, [242, 242, 242]);

    expect(removeUniformBackground(dark).removed).toBe(false);
    expect(removeUniformBackground(empty).removed).toBe(false);
  });
});
