import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { CATEGORIES, getItemSeasons, seasonsOverlap } from '../data/meta.js';
import { WeatherWidget } from '../components/WeatherWidget.jsx';
import { ItemCard } from '../components/ItemCard.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group.jsx';

export function WardrobeScreen({
  items,
  capsules,
  itemsCountLabel,
  capsulesCountLabel,
  selectedId,
  highlightId,
  onOpenItem,
  onToggleItemCapsule,
  onAddItem,
  onRemoveItem,
  onEditItem,
  onAddToBoard,
  onRequestCreateCapsule,
}) {
  const [filter, setFilter] = useState('all');
  const [weatherPlan, setWeatherPlan] = useState(null);

  // Погодный подбор — необязательный сезонный фильтр поверх гардероба.
  // «Внесезон» содержит все четыре сезона, поэтому остаётся в любой погоде.
  const weatherItems = useMemo(() => {
    if (!weatherPlan?.seasons?.length) return items;

    return items.filter((item) =>
      seasonsOverlap(getItemSeasons(item), weatherPlan.seasons),
    );
  }, [items, weatherPlan]);

  const countsByCategory = useMemo(() => {
    const counts = {};
    CATEGORIES.forEach((category) => {
      counts[category.id] = weatherItems.filter(
        (item) => item.category === category.id,
      ).length;
    });
    return counts;
  }, [weatherItems]);

  const visibleCategories = CATEGORIES.filter((category) => countsByCategory[category.id] > 0);
  const activeFilterCount =
    filter === 'all' ? weatherItems.length : countsByCategory[filter] ?? 0;
  const effectiveFilter =
    filter !== 'all' && activeFilterCount === 0 ? 'all' : filter;
  const visibleItems =
    effectiveFilter === 'all'
      ? weatherItems
      : weatherItems.filter((item) => item.category === effectiveFilter);

  function handleApplyWeather(plan) {
    if (!plan?.seasons?.length) return;
    setWeatherPlan(plan);
    setFilter('all');
  }

  function resetWeatherFilter() {
    setWeatherPlan(null);
  }

  useEffect(() => {
    if (filter !== 'all' && activeFilterCount === 0) {
      setFilter('all');
    }
  }, [filter, activeFilterCount]);

  // Если выбранная вещь не подходит под погодный фильтр, показываем её снова:
  // панель «С чем носить» не должна ссылаться на скрытую карточку.
  useEffect(() => {
    if (!selectedId || !weatherPlan) return;
    const selected = items.find((item) => item.id === selectedId);
    if (
      selected &&
      !seasonsOverlap(getItemSeasons(selected), weatherPlan.seasons)
    ) {
      setWeatherPlan(null);
    }
  }, [selectedId, items, weatherPlan]);

  // Если вещь выбрана из панели «С чем носить» и активный фильтр её скрывает,
  // возвращаем «Все», чтобы выбранная карточка была видна и подсвечена.
  useEffect(() => {
    if (!selectedId || effectiveFilter === 'all') return;
    const selected = items.find((item) => item.id === selectedId);
    if (selected && selected.category !== effectiveFilter) setFilter('all');
  }, [selectedId, items, effectiveFilter]);

  return (
    <section aria-labelledby="wardrobe-title">
      <div className="screen-head screen-head--row">
        <div>
          <div className="screen-head__title-row">
            <h1
              id="wardrobe-title"
              className="text-[38px] font-light tracking-[-0.01em] leading-none text-[#181818]"
            >
              Мой гардероб
            </h1>
            <p className="screen-head__counts">
              {itemsCountLabel} · {capsulesCountLabel}
            </p>
          </div>
          <p>Все вещи в одном месте. Нажмите на карточку — покажем, с чем её носить.</p>
        </div>
        {items.length > 0 && (
          <Button type="button" onClick={onAddItem}>
            <Plus />
            Добавить вещь
          </Button>
        )}
      </div>

      <WeatherWidget onApplySeason={handleApplyWeather} />

      {weatherPlan ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-full border border-[#E2E1DD] bg-white px-3 py-1.5">
          <span className="text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
            Погодный подбор: {weatherPlan.label} · найдено вещей: {weatherItems.length}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-1.5 py-0.5 text-[11px]"
            onClick={resetWeatherFilter}
          >
            Сбросить
          </Button>
        </div>
      ) : null}

      <ToggleGroup
        type="single"
        value={effectiveFilter}
        onValueChange={(value) => {
          if (value) setFilter(value);
        }}
        className="chips w-full"
        aria-label="Фильтр по категориям"
      >
        <ToggleGroupItem value="all" className="rounded-full px-4 py-1.5">
          Все{' '}
          <Badge
            variant="secondary"
            className="bg-transparent px-1 py-0 text-current opacity-75"
          >
            {weatherItems.length}
          </Badge>
        </ToggleGroupItem>

        {visibleCategories.map((category) => (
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
              {countsByCategory[category.id]}
            </Badge>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {visibleItems.length > 0 ? (
        <div className="item-grid">
          {visibleItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              capsules={capsules}
              isSelected={selectedId === item.id}
              isHighlighted={highlightId === item.id}
              onOpen={onOpenItem}
              onToggleItemCapsule={onToggleItemCapsule}
              onRemove={onRemoveItem}
              onEdit={onEditItem}
              onAddToBoard={onAddToBoard}
              onRequestCreateCapsule={onRequestCreateCapsule}
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state empty-state--center">
          <p>В гардеробе пока нет вещей.</p>
          <Button type="button" onClick={onAddItem}>
            <Plus />
            Добавить вещь
          </Button>
        </div>
      ) : weatherPlan && weatherItems.length === 0 ? (
        <div className="empty-state empty-state--center">
          <p>
            Под погоду «{weatherPlan.label}» пока не нашлось вещей. Добавьте
            подходящую вещь или покажите весь гардероб.
          </p>
          <Button type="button" variant="outline" onClick={resetWeatherFilter}>
            Показать все вещи
          </Button>
        </div>
      ) : (
        <div className="empty-state">
          <p>В этой категории пока пусто.</p>
        </div>
      )}
    </section>
  );
}
