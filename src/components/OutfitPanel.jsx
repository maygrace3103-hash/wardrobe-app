import { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  getCategoryLabel,
  getItemColor,
  getItemColorsLabel,
  getItemSeasonsLabel,
} from '../data/meta.js';
import { buildOutfits, getColorRelationLabel, getCompatibleItems } from '../outfitEngine.js';
import { OutfitList } from './OutfitList.jsx';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';

export function OutfitPanel({ item, allItems, onSelectItem, onClose }) {
  const otherCategoryCount = useMemo(
    () => allItems.filter((other) => other.id !== item.id && other.category !== item.category).length,
    [item, allItems],
  );
  const compatible = useMemo(() => getCompatibleItems(item, allItems), [item, allItems]);
  const outfits = useMemo(() => buildOutfits(allItems, item.id), [allItems, item.id]);

  return (
    <aside className="panel" aria-label={`С чем носить: ${item.name}`}>
      <header className="panel__header">
        <div>
          <p className="eyebrow">С чем носить</p>
          <h2 className="font-item-name">{item.name}</h2>
          <p className="panel__meta">
            {getCategoryLabel(item.category)} · {getItemSeasonsLabel(item)} ·{' '}
            {getItemColorsLabel(item)}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-[#162238] hover:bg-white hover:text-[#162238]"
          onClick={onClose}
          aria-label="Закрыть панель"
        >
          <X />
        </Button>
      </header>

      <section>
        <h3>
          Совместимые вещи{' '}
          <Badge variant="secondary" className="border border-[#E5E5E2] bg-[#F0F2F6] text-[#181818]">
            {compatible.length}
          </Badge>
        </h3>
        {compatible.length > 0 ? (
          <ul className="compatible-list">
            {compatible.map(({ item: other, relation }) => (
              <li key={other.id}>
                <button
                  type="button"
                  className="compatible-item"
                  title={`Открыть «${other.name}»`}
                  onClick={() => onSelectItem(other.id)}
                >
                  <span
                    className="color-dot color-dot--sm"
                    style={{ background: getItemColor(other).hex }}
                  />
                  <span className="compatible-item__body">
                    <span className="compatible-item__name">{other.name}</span>
                    <span className="compatible-item__meta">
                      {getCategoryLabel(other.category)} · {getColorRelationLabel(relation.level)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            {otherCategoryCount === 0
              ? 'В гардеробе нет вещей из других категорий. Добавьте вещь другого типа — с одной категорией комплект не собрать.'
              : 'Есть вещи других категорий, но ни одна не подходит по сезону. Добавьте вещь того же сезона или внесезонную.'}
          </p>
        )}
      </section>

      <section>
        <h3>
          Готовые комплекты{' '}
          <Badge variant="secondary" className="border border-[#E5E5E2] bg-[#F0F2F6] text-[#181818]">
            {outfits.length}
          </Badge>
        </h3>
        <OutfitList
          outfits={outfits}
          emptyText="Не хватает вещей для комплекта: нужны топ или рубашка/свитер, низ и обувь подходящего сезона."
        />
      </section>
    </aside>
  );
}
