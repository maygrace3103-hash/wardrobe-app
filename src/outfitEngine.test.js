import { describe, expect, it } from 'vitest';

import {
  buildOutfits,
  buildOutfitsWithCandidates,
  getCompatibleItems,
  isSeasonCompatible,
} from './outfitEngine.js';

function makeItem({
  id,
  category,
  seasons,
  colors = ['white'],
  name = id,
}) {
  return { id, name, category, colors, seasons };
}

const summer = ['summer'];
const autumn = ['autumn'];

describe('outfitEngine: сезонная совместимость', () => {
  it('считает вещи совместимыми только при пересечении сезонов', () => {
    const top = makeItem({ id: 'top', category: 'tops', seasons: summer });
    const summerBottom = makeItem({
      id: 'summer-bottom',
      category: 'bottom',
      seasons: summer,
    });
    const winterBottom = makeItem({
      id: 'winter-bottom',
      category: 'bottom',
      seasons: ['winter'],
    });

    expect(isSeasonCompatible(top, summerBottom)).toBe(true);
    expect(isSeasonCompatible(top, winterBottom)).toBe(false);
    expect(isSeasonCompatible(top, null)).toBe(false);
    expect(isSeasonCompatible(null, summerBottom)).toBe(false);
  });

  it('исключает из совместимых свою вещь и вещи той же категории', () => {
    const top = makeItem({
      id: 'top-1',
      category: 'tops',
      seasons: summer,
      name: 'Белая футболка',
    });
    const otherTop = makeItem({
      id: 'top-2',
      category: 'tops',
      seasons: summer,
      name: 'Чёрная футболка',
    });
    const bottom = makeItem({
      id: 'bottom-1',
      category: 'bottom',
      seasons: summer,
      name: 'Джинсы',
    });
    const winterShoes = makeItem({
      id: 'shoes-winter',
      category: 'shoes',
      seasons: ['winter'],
      name: 'Ботинки',
    });

    const compatible = getCompatibleItems(top, [top, otherTop, bottom, winterShoes]);

    expect(compatible.map((entry) => entry.item.id)).toEqual(['bottom-1']);
    expect(compatible[0].relation).toMatchObject({ level: 'neutral' });
  });
});

describe('outfitEngine: сборка базового комплекта', () => {
  it('собирает топ + низ + обувь и не теряет необязательные слоты', () => {
    const items = [
      makeItem({
        id: 'top',
        category: 'tops',
        seasons: summer,
        colors: ['white'],
        name: 'Белая футболка',
      }),
      makeItem({
        id: 'bottom',
        category: 'bottom',
        seasons: summer,
        colors: ['navy'],
        name: 'Синие джинсы',
      }),
      makeItem({
        id: 'shoes',
        category: 'shoes',
        seasons: summer,
        colors: ['white'],
        name: 'Белые кеды',
      }),
      makeItem({
        id: 'accessory',
        category: 'accessory',
        seasons: summer,
        colors: ['brown'],
        name: 'Ремень',
      }),
    ];

    const outfits = buildOutfits(items, null, [], 4);

    expect(outfits.length).toBeGreaterThan(0);
    outfits.forEach((outfit) => {
      expect(outfit.slots.foundation?.id).toBe('top');
      expect(outfit.slots.bottom?.id).toBe('bottom');
      expect(outfit.slots.shoes?.id).toBe('shoes');
      expect(outfit.seasons).toContain('summer');
      expect(outfit.note).toContain('Лето');
    });

    expect(outfits[0].slots.accessory?.id).toBe('accessory');
  });

  it('не собирает комплект, если у вещей нет общего сезона', () => {
    const items = [
      makeItem({ id: 'top', category: 'tops', seasons: summer }),
      makeItem({ id: 'bottom', category: 'bottom', seasons: ['winter'] }),
      makeItem({ id: 'shoes', category: 'shoes', seasons: summer }),
    ];

    expect(buildOutfits(items, null, [], 4)).toEqual([]);
  });
});

describe('outfitEngine: фокус и верхняя одежда', () => {
  it('включает фокусную вещь во все комплекты и сохраняет оба верхних слоя', () => {
    const items = [
      makeItem({
        id: 'top-1',
        category: 'tops',
        seasons: autumn,
        colors: ['white'],
        name: 'Белая рубашка',
      }),
      makeItem({
        id: 'top-2',
        category: 'tops',
        seasons: autumn,
        colors: ['black'],
        name: 'Чёрный топ',
      }),
      makeItem({
        id: 'shirt',
        category: 'shirts_sweaters',
        seasons: autumn,
        colors: ['grey'],
        name: 'Серый свитер',
      }),
      makeItem({
        id: 'trench',
        category: 'outerwear',
        seasons: autumn,
        colors: ['beige'],
        name: 'Бежевый тренч',
      }),
      makeItem({
        id: 'coat',
        category: 'outerwear',
        seasons: autumn,
        colors: ['black'],
        name: 'Чёрное пальто',
      }),
      makeItem({
        id: 'bottom',
        category: 'bottom',
        seasons: autumn,
        colors: ['navy'],
        name: 'Тёмные брюки',
      }),
      makeItem({
        id: 'shoes',
        category: 'shoes',
        seasons: autumn,
        colors: ['black'],
        name: 'Ботинки',
      }),
    ];

    const focused = buildOutfits(items, 'top-1', [], 10);
    expect(focused.length).toBeGreaterThan(0);
    focused.forEach((outfit) => {
      expect(
        Object.values(outfit.slots).some((item) => item?.id === 'top-1'),
      ).toBe(true);
    });

    const { candidates } = buildOutfitsWithCandidates(items, null, [], 20);
    const outerIds = candidates
      .map((outfit) => outfit.slots.outer?.id)
      .filter(Boolean);

    expect(outerIds).toContain('trench');
    expect(outerIds).toContain('coat');
    expect(candidates.some((outfit) => outfit.kind === 'layered')).toBe(true);
  });

  it('поднимает комплекты с priorityIds в начало выдачи', () => {
    const items = [
      makeItem({ id: 'top', category: 'tops', seasons: summer }),
      makeItem({ id: 'bottom', category: 'bottom', seasons: summer }),
      makeItem({ id: 'shoes-1', category: 'shoes', seasons: summer }),
      makeItem({ id: 'shoes-2', category: 'shoes', seasons: summer }),
    ];

    const outfits = buildOutfits(items, null, ['shoes-2'], 2);

    expect(outfits.length).toBeGreaterThan(0);
    expect(
      Object.values(outfits[0].slots).some((item) => item?.id === 'shoes-2'),
    ).toBe(true);
  });
});
