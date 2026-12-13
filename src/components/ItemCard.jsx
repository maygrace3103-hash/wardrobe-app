import { useEffect, useState } from 'react';
import { LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import {
  getCategoryLabel,
  getItemColors,
  getItemColorsLabel,
  getItemImage,
  getItemSeasonsLabel,
} from '../data/meta.js';
import { cn } from '../lib/utils.js';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';
import { Checkbox } from './ui/checkbox.jsx';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.jsx';

function capsuleButtonLabel(memberships) {
  if (memberships.length === 0) return '+ В капсулу';
  if (memberships.length === 1) return `В капсуле: ${memberships[0].name}`;
  return `В ${memberships.length} капсулах`;
}

export function ItemCard({
  item,
  capsules,
  isSelected,
  isHighlighted,
  onOpen,
  onToggleItemCapsule,
  onRemove,
  onEdit,
  onAddToBoard,
  onRequestCreateCapsule,
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const colors = getItemColors(item);
  const image = getItemImage(item);
  const memberships = capsules.filter((capsule) => capsule.itemIds.includes(item.id));
  const inAnyCapsule = memberships.length > 0;

  useEffect(() => {
    if (!confirmingDelete) return undefined;
    const timer = setTimeout(() => setConfirmingDelete(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmingDelete]);

  const className = cn(
    'item-card group',
    isSelected && 'is-selected',
    isHighlighted && 'is-highlighted',
  );

  function handleDeleteClick(event) {
    event.stopPropagation();

    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }

    onRemove(item);
  }

  return (
    <article
      className={className}
      role="button"
      tabIndex={0}
      aria-label={`${item.name}, ${getCategoryLabel(item.category)}. Открыть панель «С чем носить»`}
      onClick={() => onOpen(item.id)}
      onKeyDown={(event) => {
        // Enter/Space на кнопках внутри карточки не должны открывать панель.
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(item.id);
        }
      }}
    >
      {/* Студийный слот: фотография вещи, если она есть, или пустая плашка */}
      <div
        className={cn(
          'item-card__stage relative flex aspect-[4/4] w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl border bg-[#F0F2F6] transition-colors',
          isSelected
            ? 'border-[#162238] ring-1 ring-[#162238]'
            : 'border-transparent group-hover:border-[#162238]',
        )}
      >
        {image ? (
          <img
            src={image}
            alt={item.name}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <>
            {/* Пока фото нет — аккуратный ряд цветовых маркеров и тихая подпись */}
            <span className="flex -space-x-1" aria-hidden="true">
              {colors.map((color) => (
                <span
                  key={color.id}
                  className="h-4 w-4 rounded-full border border-[#9AA3B2]"
                  style={{ backgroundColor: color.hex }}
                />
              ))}
            </span>
            <span className="text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
              Без фото
            </span>
          </>
        )}

        {/* Деликатные действия в правом верхнем углу: карандаш и корзина.
            stopPropagation не даёт открыть панель «С чем носить». */}
        <div
          className="absolute top-3 right-3 flex items-center gap-0.5"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="p-1.5 text-[#525866] opacity-0 transition-all group-hover:opacity-75 hover:!opacity-100 hover:text-[#162238] focus-visible:opacity-100"
            aria-label={`Редактировать вещь «${item.name}»`}
            title="Редактировать вещь"
            onClick={(event) => {
              event.stopPropagation();
              onEdit(item);
            }}
          >
            <Pencil className="size-4" />
          </button>
          <button
            type="button"
            className={cn(
              'item-card__delete transition-all',
              confirmingDelete
                ? 'rounded-full bg-[#B91C1C] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-white opacity-100 hover:bg-[#991B1B]'
                : 'p-1.5 text-[#525866] opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:text-[#162238] focus-visible:opacity-100',
            )}
            aria-label={
              confirmingDelete
                ? `Подтвердить удаление «${item.name}»`
                : `Удалить вещь «${item.name}»`
            }
            title={confirmingDelete ? 'Нажмите ещё раз, чтобы удалить' : 'Удалить вещь'}
            onClick={handleDeleteClick}
          >
            {confirmingDelete ? 'Удалить?' : <Trash2 className="size-4" />}
          </button>
        </div>
      </div>

      {/* Подписи и кнопка сразу под плашкой на чистом белом фоне #FFFFFF */}
      <div className="item-card__body flex flex-1 flex-col pt-3">
        <p className="item-card__meta text-[11px] uppercase tracking-[0.06em] text-[#525866]">
          <span>{getCategoryLabel(item.category)}</span>
          <span>·</span>
          <span>{getItemSeasonsLabel(item)}</span>
          <span>·</span>
          <span>{getItemColorsLabel(item)}</span>
        </p>

        <h3 className="item-card__title font-item-name mt-1 text-[15px] font-medium tracking-[-0.02em] text-[#181818]">
          {item.name}
        </h3>

        <div
          className="item-card__footer mt-auto flex items-center gap-1.5 pt-3"
          onClick={(event) => event.stopPropagation()}
        >
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={inAnyCapsule ? 'default' : 'outline'}
                size="sm"
                className={cn(
                  'item-card__capsule-btn min-w-0 flex-1 justify-center',
                  inAnyCapsule && 'is-active',
                )}
                aria-label={capsuleButtonLabel(memberships)}
                title={capsuleButtonLabel(memberships)}
                onClick={(event) => event.stopPropagation()}
              >
                <span className="truncate">{capsuleButtonLabel(memberships)}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="center"
              className="w-60 rounded-2xl border-[#E5E5E2] bg-white p-2.5 shadow-lg"
              aria-label={`Капсулы для «${item.name}»`}
              onClick={(event) => event.stopPropagation()}
            >
              {capsules.length === 0 ? (
                <div className="flex flex-col gap-2 p-1">
                  <p className="text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
                    Сначала создайте капсулу
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestCreateCapsule();
                    }}
                  >
                    Создать капсулу
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <p className="px-2 py-1 text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
                    Добавить в капсулы
                  </p>
                  {capsules.map((capsule) => {
                    const checked = capsule.itemIds.includes(item.id);
                    const checkboxId = `capsule-${item.id}-${capsule.id}`;
                    return (
                      <label
                        key={capsule.id}
                        htmlFor={checkboxId}
                        className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-[#F0F2F6]"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          onCheckedChange={() => onToggleItemCapsule(item.id, capsule.id)}
                        />
                        <span className="flex-1 truncate font-medium text-[#181818]">
                          {capsule.name}
                        </span>
                        <Badge
                          variant="secondary"
                          className="rounded-full border border-[#E5E5E2] bg-[#F0F2F6] px-1.5 text-[#162238]"
                        >
                          {capsule.itemIds.length}
                        </Badge>
                      </label>
                    );
                  })}
                </div>
              )}
            </PopoverContent>
          </Popover>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 justify-center"
            aria-label={`Поставить вещь «${item.name}» на доску образа`}
            title={
              image
                ? 'Открыть в конструкторе образов'
                : 'Сначала добавьте фото — откроется форма'
            }
            onClick={(event) => {
              event.stopPropagation();
              onAddToBoard(item);
            }}
          >
            <LayoutGrid />
            На доску
          </Button>
        </div>
      </div>
    </article>
  );
}
