import { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';

import {
  CATEGORIES,
  getCategoryLabel,
  getItemColors,
  getItemImage,
  getItemSeasonsLabel,
} from '../data/meta.js';
import { buildOutfitsWithCandidates } from '../outfitEngine.js';
import { OutfitList } from '../components/OutfitList.jsx';
import { CapsulePickerModal } from '../components/CapsulePickerModal.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs.jsx';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group.jsx';
import { cn } from '../lib/utils.js';

const REQUIRED_HINTS = [
  {
    id: 'foundation',
    label: 'футболку/топ или рубашку/свитер',
    isPresent: (items) =>
      items.some((item) => item.category === 'tops' || item.category === 'shirts_sweaters'),
  },
  {
    id: 'bottom',
    label: 'низ',
    isPresent: (items) => items.some((item) => item.category === 'bottom'),
  },
  {
    id: 'shoes',
    label: 'обувь',
    isPresent: (items) => items.some((item) => item.category === 'shoes'),
  },
];

const SEASON_TABS = [
  { id: 'all', label: 'Все' },
  { id: 'spring', label: 'Весна' },
  { id: 'summer', label: 'Лето' },
  { id: 'autumn', label: 'Осень' },
  { id: 'winter', label: 'Зима' },
];

// Крупная карточка вещи в капсуле: квадратное превью, название, категория и
// сезон. Если фото нет — цветовая заглушка по палитре вещи.
function CapsuleItemCard({ item, onOpen, onRemove }) {
  const image = getItemImage(item);
  const palette = getItemColors(item).map((color) => color.hex);
  const placeholderBackground =
    palette.length > 1
      ? `linear-gradient(135deg, ${palette.slice(0, 4).join(', ')})`
      : palette[0] ?? '#D5DAE2';

  return (
    <li className="capsule-card">
      <button
        type="button"
        className={cn(
          'capsule-card__preview',
          image && item.imageHasAlpha && 'capsule-card__preview--cutout',
        )}
        style={image ? undefined : { background: placeholderBackground }}
        onClick={() => onOpen(item.id)}
        aria-label={`Открыть вещь «${item.name}»`}
      >
        {image ? (
          <img
            src={image}
            alt={item.name}
            loading="lazy"
            className={cn(
              'capsule-card__image',
              item.imageHasAlpha && 'capsule-card__image--cutout',
            )}
          />
        ) : (
          <span className="capsule-card__placeholder-pill">Без фото</span>
        )}
      </button>

      <div className="capsule-card__body">
        <button
          type="button"
          className="capsule-card__name font-item-name"
          onClick={() => onOpen(item.id)}
        >
          {item.name}
        </button>
        <p className="capsule-card__meta">
          {getCategoryLabel(item.category)} · {getItemSeasonsLabel(item)}
        </p>
        <button
          type="button"
          className="capsule-card__remove"
          onClick={() => onRemove(item.id)}
        >
          Убрать
        </button>
      </div>
    </li>
  );
}

export function CapsuleScreen({
  items,
  capsules,
  activeCapsule,
  capsuleItems,
  onSelectCapsule,
  onCreateCapsule,
  onDeleteCapsule,
  onOpenItem,
  onToggleItemInCapsule,
  onApplyItems,
  onAddToBoard,
  createRequested = false,
  onCreateRequestHandled,
}) {
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [priorityIds, setPriorityIds] = useState([]);
  const [activeSeason, setActiveSeason] = useState('all');

  // Только что добавленные вещи поднимаем в выдаче образов; берём с запасом,
  // чтобы потом разложить комплекты по сезонным вкладкам. Кандидаты нужны,
  // чтобы показать вещи капсулы, которые не вошли ни в один комплект.
  const { outfits, unusedItems } = useMemo(() => {
    const { outfits: builtOutfits, candidates } = buildOutfitsWithCandidates(
      capsuleItems,
      null,
      priorityIds,
      30,
    );
    const usedItemIds = new Set();

    candidates.forEach((outfit) => {
      Object.values(outfit.slots).forEach((item) => {
        if (item) usedItemIds.add(item.id);
      });
    });

    return {
      outfits: builtOutfits,
      unusedItems: capsuleItems.filter((item) => !usedItemIds.has(item.id)),
    };
  }, [capsuleItems, priorityIds]);

  // Конкретные сезоны в выдаче. «Все» — это режим показа, а не сезон:
  // вкладки нужны только когда образы покрывают два и более сезона.
  const concreteSeasons = SEASON_TABS.filter(
    (tab) => tab.id !== 'all' && outfits.some((outfit) => outfit.seasons.includes(tab.id)),
  );
  const showSeasonTabs = concreteSeasons.length > 1;

  const visibleOutfits = (
    activeSeason === 'all'
      ? outfits
      : outfits.filter((outfit) => outfit.seasons.includes(activeSeason))
  ).slice(0, 6);

  // Подтверждение удаления капсулы само снимается через несколько секунд.
  useEffect(() => {
    if (!pendingDeleteId) return undefined;
    const timer = setTimeout(() => setPendingDeleteId(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingDeleteId]);

  // Переход «Создать капсулу» из поповера на карточке в гардеробе.
  useEffect(() => {
    if (!createRequested) return;
    setIsCreating(true);
    onCreateRequestHandled?.();
  }, [createRequested, onCreateRequestHandled]);

  // Если вкладки скрылись или активный сезон пропал после изменения состава —
  // возвращаемся к «Все», чтобы не остаться в невидимом фильтре.
  useEffect(() => {
    if (activeSeason === 'all') return;
    if (!showSeasonTabs || !concreteSeasons.some((tab) => tab.id === activeSeason)) {
      setActiveSeason('all');
    }
  }, [activeSeason, showSeasonTabs, concreteSeasons]);

  const missingCategories = REQUIRED_HINTS.filter((hint) => !hint.isPresent(capsuleItems));

  function countFor(categoryId) {
    return capsuleItems.filter((item) => item.category === categoryId).length;
  }

  function handleSelectCapsule(capsuleId) {
    setPriorityIds([]);
    setActiveSeason('all');
    onSelectCapsule(capsuleId);
  }

  async function handleCreate(event) {
    event.preventDefault();
    const name = newName.trim();

    if (!name) {
      setCreateError('Введите название капсулы');
      return;
    }

    const duplicate = capsules.some(
      (capsule) => capsule.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      setCreateError('Капсула с таким названием уже есть');
      return;
    }

    const result = await onCreateCapsule(name);
    if (!result?.ok) {
      setCreateError(result?.error ?? 'Не удалось создать капсулу');
      return;
    }

    setNewName('');
    setCreateError('');
    setIsCreating(false);
    setPriorityIds([]);
    setActiveSeason('all');
  }

  function cancelCreate() {
    setIsCreating(false);
    setNewName('');
    setCreateError('');
  }

  function handleApplyItems(capsuleId, itemIds) {
    const previous = new Set(activeCapsule?.itemIds ?? []);
    setPriorityIds(itemIds.filter((id) => !previous.has(id)));
    setActiveSeason('all');
    onApplyItems(capsuleId, itemIds);
  }

  function renderCreateForm() {
    return (
      <form className="capsule-create" onSubmit={handleCreate}>
        <Input
          autoFocus
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value);
            if (createError) setCreateError('');
          }}
          placeholder="Название капсулы"
          aria-label="Название новой капсулы"
          maxLength={60}
          className="h-8 w-44 rounded-full text-sm"
        />
        <Button type="submit" size="sm">
          Создать
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={cancelCreate}>
          Отмена
        </Button>
      </form>
    );
  }

  // Стартовое состояние: капсул ещё нет — показываем онбординг.
  if (capsules.length === 0) {
    return (
      <section aria-labelledby="capsule-title">
        <div className="screen-head">
          <h1
            id="capsule-title"
            className="text-[38px] font-light tracking-[-0.01em] leading-none text-[#181818]"
          >
            Капсула
          </h1>
        </div>

        {isCreating ? (
          <div className="onboarding onboarding--create">
            <h2>Новая капсула</h2>
            <p>Задайте название по сезону или стилю и нажмите «Создать».</p>
            {renderCreateForm()}
          </div>
        ) : (
          <div className="onboarding">
            <h2>У вас пока нет ни одной капсулы</h2>
            <p>
              Нажмите «+ Новая капсула», задайте название (по сезону или стилю, например «Офис»,
              «Лето», «Отпуск»), а затем добавьте вещи из гардероба.
            </p>
            <Button
              type="button"
              className="onboarding__cta"
              onClick={() => setIsCreating(true)}
            >
              <Plus />
              Создать первую капсулу
            </Button>
          </div>
        )}

        {createError ? (
          <p className="form__error" role="alert">
            {createError}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section aria-labelledby="capsule-title">
      <div className="screen-head">
        <h1
          id="capsule-title"
          className="text-[38px] font-light tracking-[-0.01em] leading-none text-[#181818]"
        >
          Капсула
        </h1>
        <p>
          Выберите капсулу или создайте новую. Отмечайте вещи в гардеробе кнопкой «+ В капсулу» —
          здесь появятся идеи образов из вещей этой капсулы.
        </p>
      </div>

      <div className="capsule-tabs">
        <Tabs
          value={activeCapsule?.id ?? ''}
          onValueChange={handleSelectCapsule}
          className="flex flex-row items-center gap-2"
        >
          <TabsList
            className="h-auto gap-2 border-0 bg-transparent p-0"
            aria-label="Капсулы"
          >
            {capsules.map((capsule) => {
              const isActive = activeCapsule?.id === capsule.id;
              return (
                <div
                  className={cn('capsule-tab-wrap', isActive && 'is-active')}
                  key={capsule.id}
                >
                  <TabsTrigger
                    value={capsule.id}
                    className="border-0 px-4"
                  >
                    {capsule.name}
                    <Badge
                      variant="secondary"
                      className="bg-transparent px-1 py-0 text-current opacity-80"
                    >
                      {capsule.itemIds.length}
                    </Badge>
                  </TabsTrigger>

                  {pendingDeleteId === capsule.id ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        onDeleteCapsule(capsule.id);
                        setPendingDeleteId(null);
                        setPriorityIds([]);
                        setIsPickerOpen(false);
                      }}
                    >
                      Удалить?
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Удалить капсулу «${capsule.name}»`}
                      title="Удалить капсулу"
                      onClick={() => setPendingDeleteId(capsule.id)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </TabsList>
        </Tabs>

        {isCreating ? (
          renderCreateForm()
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreating(true)}
          >
            + Новая капсула
          </Button>
        )}

        {activeCapsule && capsuleItems.length > 0 ? (
          <Button
            type="button"
            size="sm"
            className="ml-auto"
            onClick={() => setIsPickerOpen(true)}
          >
            + Выбрать вещи из гардероба
          </Button>
        ) : null}
      </div>

      {createError ? (
        <p className="form__error" role="alert">
          {createError}
        </p>
      ) : null}

      {activeCapsule ? (
        <>
          {capsuleItems.length === 0 ? (
            <div className="empty-state">
              <p>
                В капсуле «{activeCapsule.name}» пока нет вещей. Выберите их из гардероба — блок
                «Идеи образов» соберётся сам.
              </p>
              <Button
                type="button"
                onClick={() => setIsPickerOpen(true)}
              >
                + Выбрать вещи из гардероба
              </Button>
            </div>
          ) : (
            <>
              <div className="capsule-summary">
                <div className="stat">
                  <div className="stat__value">{capsuleItems.length}</div>
                  <div className="stat__label">вещей в капсуле</div>
                </div>

                {CATEGORIES.map((category) => (
                  <div className="stat" key={category.id}>
                    <div className="stat__value">{countFor(category.id)}</div>
                    <div className="stat__label">{category.label}</div>
                  </div>
                ))}
              </div>

              <section className="section">
                <h2>Вещи в капсуле</h2>
                <ul className="capsule-grid">
                  {capsuleItems.map((item) => (
                    <CapsuleItemCard
                      key={item.id}
                      item={item}
                      onOpen={onOpenItem}
                      onRemove={(itemId) =>
                        onToggleItemInCapsule(itemId, activeCapsule.id)
                      }
                    />
                  ))}
                </ul>
              </section>

              <section className="section">
                <h2>Идеи образов</h2>

                {showSeasonTabs ? (
                  <ToggleGroup
                    type="single"
                    value={activeSeason}
                    onValueChange={(value) => {
                      if (value) setActiveSeason(value);
                    }}
                    className="season-tabs mb-3 w-full flex-wrap justify-start"
                    aria-label="Сезон образов"
                  >
                    <ToggleGroupItem value="all" className="rounded-full px-4 py-1.5">
                      Все
                    </ToggleGroupItem>
                    {concreteSeasons.map((tab) => (
                      <ToggleGroupItem
                        key={tab.id}
                        value={tab.id}
                        className="rounded-full px-4 py-1.5"
                      >
                        {tab.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                ) : null}

                {missingCategories.length > 0 ? (
                  <p className="hint">
                    Чтобы собрать комплект, добавьте в капсулу:{' '}
                    {missingCategories.map((hint) => hint.label).join(', ')}.
                  </p>
                ) : null}

                <OutfitList
                  outfits={visibleOutfits}
                  onAddToBoard={onAddToBoard}
                  emptyText={
                    activeSeason === 'all'
                      ? 'Комплектов пока нет: нужны топ или рубашка/свитер, низ и обувь подходящего сезона.'
                      : 'Для этого сезона пока нет комплектов.'
                  }
                />

                {unusedItems.length > 0 ? (
                  <p className="outfit-unused">
                    Не вошли в образы: {unusedItems.map((item) => item.name).join(', ')}
                  </p>
                ) : null}
              </section>
            </>
          )}
        </>
      ) : null}

      {isPickerOpen && activeCapsule ? (
        <CapsulePickerModal
          capsule={activeCapsule}
          items={items}
          onClose={() => setIsPickerOpen(false)}
          onApply={(capsuleId, itemIds) => {
            handleApplyItems(capsuleId, itemIds);
            setIsPickerOpen(false);
          }}
        />
      ) : null}
    </section>
  );
}
