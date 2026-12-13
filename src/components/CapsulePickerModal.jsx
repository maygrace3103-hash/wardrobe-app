import { useState } from 'react';
import { Plus } from 'lucide-react';

import {
  CATEGORIES,
  SEASONS,
  getCategoryLabel,
  getItemColors,
  getItemColorsLabel,
  getItemSeasons,
  getItemSeasonsLabel,
  isAllSeasons,
} from '../data/meta.js';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';
import { Checkbox } from './ui/checkbox.jsx';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.jsx';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';

export function CapsulePickerModal({ capsule, items, onClose, onApply }) {
  const [selected, setSelected] = useState(
    () => new Set(capsule.itemIds.filter((id) => items.some((item) => item.id === id))),
  );
  const [filter, setFilter] = useState('all');
  // 'any' — без фильтра по сезону. 'all' — только внесезонные вещи.
  const [seasonFilter, setSeasonFilter] = useState('any');

  function matchesCategory(item, categoryId) {
    return categoryId === 'all' || item.category === categoryId;
  }

  // Конкретный сезон включает вещи, у которых он есть в массиве seasons.
  // «Внесезон» — вещи, у которых выбраны все четыре сезона.
  function matchesSeason(item, seasonId) {
    if (seasonId === 'any') return true;

    const itemSeasons = getItemSeasons(item);
    if (seasonId === 'all') return isAllSeasons(itemSeasons);
    return itemSeasons.includes(seasonId);
  }

  const visibleItems = items.filter(
    (item) => matchesCategory(item, filter) && matchesSeason(item, seasonFilter),
  );

  function toggle(itemId) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function handleApply() {
    // Сохраняем порядок вещей как в гардеробе.
    const itemIds = items.filter((item) => selected.has(item.id)).map((item) => item.id);
    onApply(capsule.id, itemIds);
  }

  function countFor(categoryId) {
    return items.filter(
      (item) => matchesCategory(item, categoryId) && matchesSeason(item, seasonFilter),
    ).length;
  }

  function countForSeason(seasonId) {
    return items.filter((item) => matchesCategory(item, filter) && matchesSeason(item, seasonId)).length;
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <p className="eyebrow">Капсула</p>
          <DialogTitle>Вещи для «{capsule.name}»</DialogTitle>
        </DialogHeader>

        <ToggleGroup
          type="single"
          value={filter}
          onValueChange={(value) => {
            if (value) setFilter(value);
          }}
          className="picker-chips w-full flex-wrap justify-start"
          aria-label="Фильтр по категориям"
        >
          <ToggleGroupItem
            value="all"
            className="rounded-full px-4 py-1.5"
          >
            Все{' '}
            <Badge
              variant="secondary"
              className="bg-transparent px-1 py-0 text-current opacity-75"
            >
              {countFor('all')}
            </Badge>
          </ToggleGroupItem>
          {CATEGORIES.map((category) => (
            <ToggleGroupItem
              key={category.id}
              value={category.id}
              className="rounded-full px-4 py-1.5"
            >
              {category.label}{' '}
              <Badge
                variant="secondary"
                className="bg-transparent px-1 py-0 text-current opacity-75"
              >
                {countFor(category.id)}
              </Badge>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <ToggleGroup
          type="single"
          value={seasonFilter}
          onValueChange={(value) => {
            if (value) setSeasonFilter(value);
          }}
          className="picker-chips picker-chips--seasons w-full flex-wrap justify-start"
          aria-label="Фильтр по сезону"
        >
          <span className="picker-chips__label">Сезон:</span>
          <ToggleGroupItem
            value="any"
            className="rounded-full px-4 py-1.5"
          >
            Все{' '}
            <Badge
              variant="secondary"
              className="bg-transparent px-1 py-0 text-current opacity-75"
            >
              {countForSeason('any')}
            </Badge>
          </ToggleGroupItem>
          {SEASONS.map((season) => (
            <ToggleGroupItem
              key={season.id}
              value={season.id}
              className="rounded-full px-4 py-1.5"
            >
              {season.label}{' '}
              <Badge
                variant="secondary"
                className="bg-transparent px-1 py-0 text-current opacity-75"
              >
                {countForSeason(season.id)}
              </Badge>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {items.length === 0 ? (
          <p className="empty">В гардеробе пока нет вещей — добавьте их кнопкой «Добавить вещь».</p>
        ) : visibleItems.length === 0 ? (
          <p className="empty">По выбранным фильтрам вещей нет.</p>
        ) : (
          <ul className="picker-list">
            {visibleItems.map((item) => {
              const checked = selected.has(item.id);
              const colors = getItemColors(item);
              const checkboxId = `picker-${item.id}`;

              return (
                <li key={item.id}>
                  <label
                    htmlFor={checkboxId}
                    className={`picker-item${checked ? ' is-checked' : ''}`}
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      onCheckedChange={() => toggle(item.id)}
                    />
                    <span className="flex -space-x-1" aria-hidden="true">
                      {colors.map((color) => (
                        <span
                          key={color.id}
                          className="color-dot"
                          style={{ background: color.hex }}
                        />
                      ))}
                    </span>
                    <span className="picker-item__body">
                      <span className="picker-item__name">{item.name}</span>
                      <span className="picker-item__meta">
                        {getCategoryLabel(item.category)} · {getItemSeasonsLabel(item)} ·{' '}
                        {getItemColorsLabel(item)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter className="picker-actions sm:justify-between">
          <span className="picker-count">Выбрано: {selected.size}</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button type="button" onClick={handleApply}>
              <Plus />
              Сохранить состав
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
