import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  ImagePlus,
  LayoutGrid,
  Layers,
  MapPin,
  Move,
  Palette,
  Plus,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import {
  CATEGORIES,
  getCategoryLabel,
  getItemColors,
  getItemImage,
} from '../data/meta.js';
import { buildOutfits } from '../outfitEngine.js';
import {
  LOOKBOOK_SLOTS,
  LOOKBOOK_SLOT_MAP,
  applyItemsToLookbook,
  createEmptyLookbookLook,
  getFilledLookbookSlotCount,
  getLookbookSlot,
  getLookbookSlotItemIds,
} from '../lib/lookbook.js';
import { analyzeLookbook } from '../lib/stylist.js';
import { cn } from '../lib/utils.js';
import { imageHasTransparency } from '../lib/imageUtils.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';

const OUTFIT_SLOT_ORDER = ['foundation', 'mid', 'outer', 'bottom', 'shoes', 'accessory'];
const FALLBACK_ITEM_COLOR = '#181818';

const CANVAS_TONES = [
  {
    id: 'light',
    color: '#F6F7F9',
    hint: 'Светлый фон — лучше всего для тёмных, ярких и серых вещей',
  },
  {
    id: 'studio',
    color: '#E2E6ED',
    hint: 'Студийный серый фон — оптимален для белых и светлых вещей',
  },
  {
    id: 'dark',
    color: '#242B3A',
    hint: 'Тёмный графитовый фон — максимальный контраст для белых, серых и пастельных вещей',
  },
];

// Безопасный разбор для случая, если стилист не смог обработать
// повреждённую вещь: панель показывает нейтральный текст, а не падает.
const FALLBACK_ANALYSIS = {
  empty: true,
  count: 0,
  index: 0,
  indexLabel: 'Разбор временно недоступен',
  palette: [],
  paletteLabel: '',
  seasons: [],
  seasonLabel: '',
  seasonNote: '',
  presentSlots: [],
  missingSlots: LOOKBOOK_SLOTS,
  missingRequired: LOOKBOOK_SLOTS.filter((slot) =>
    ['top', 'bottom', 'shoes'].includes(slot.id),
  ),
  breakdown: [],
  recommendation:
    'Не удалось построить разбор образа. Вещи на холсте сохранены — измените состав или попробуйте ещё раз.',
  occasion: null,
};

// Стартовая композиция: две воздушные строки флэтлей-коллажа. Позиции заданы
// в процентах от холста, поэтому доска одинаково красиво раскладывается на
// любой ширине. Пользователь может перетащить любую вещь и изменить её
// масштаб или поворот через мини-панель.
const DEFAULT_POSITIONS = {
  layer: { x: 3, y: 3.5, width: 36, scale: 1, rotation: 0 },
  top: { x: 34, y: 4, width: 31, scale: 1, rotation: 0 },
  accessory: { x: 74, y: 5, width: 20, scale: 1, rotation: 0 },
  bottom: { x: 6, y: 51.5, width: 32, scale: 1, rotation: 0 },
  shoes: { x: 58, y: 53, width: 32, scale: 1, rotation: 0 },
};

function resolvePosition(slotId, itemId, index, positions) {
  // Старые/повреждённые позиции не должны давать NaN в CSS и падать на
  // отсутствующей группе. Все числа приводим к безопасному диапазону.
  const base = DEFAULT_POSITIONS[slotId] ?? DEFAULT_POSITIONS.top;
  const stored = positions?.[itemId] ?? {};
  const offsetX = index === 0 ? 0 : (index % 2 === 1 ? 4 : -4);
  const offsetY = index * 4;
  const baseX = base.x + offsetX;
  const baseY = base.y + offsetY;
  const storedX = Number(stored.x);
  const storedY = Number(stored.y);
  const storedWidth = Number(stored.width);
  const storedScale = Number(stored.scale);
  const storedRotation = Number(stored.rotation);
  const width = Number.isFinite(storedWidth)
    ? Math.min(60, Math.max(10, storedWidth))
    : base.width;
  const x = Math.min(
    100 - width - 1,
    Math.max(1, Number.isFinite(storedX) ? storedX : baseX),
  );
  const y = Math.min(
    92,
    Math.max(1, Number.isFinite(storedY) ? storedY : baseY),
  );

  return {
    ...base,
    x,
    y,
    width,
    scale: Number.isFinite(storedScale)
      ? Math.min(1.6, Math.max(0.5, storedScale))
      : 1,
    rotation: Number.isFinite(storedRotation) ? storedRotation : 0,
  };
}

function safeItemColorHex(item) {
  try {
    return getItemColors(item)[0]?.hex || FALLBACK_ITEM_COLOR;
  } catch {
    return FALLBACK_ITEM_COLOR;
  }
}

function safeItemImage(item) {
  try {
    const image = getItemImage(item);
    return typeof image === 'string' && image.trim() ? image : null;
  } catch {
    return null;
  }
}

function pluralizeRu(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function outfitItems(outfit) {
  if (!outfit) return [];
  return OUTFIT_SLOT_ORDER.map((slot) => outfit.slots?.[slot]).filter(Boolean);
}

function useImageTransparency(image, knownTransparent = false) {
  const [transparent, setTransparent] = useState(() =>
    knownTransparent || (image ? image.startsWith('data:image/png') : false),
  );

  useEffect(() => {
    if (knownTransparent) {
      setTransparent(true);
      return undefined;
    }

    if (!image) {
      setTransparent(false);
      return undefined;
    }

    let active = true;
    imageHasTransparency(image)
      .then((value) => {
        if (active) setTransparent(value);
      })
      .catch(() => {
        if (active) setTransparent(false);
      });

    return () => {
      active = false;
    };
  }, [image, knownTransparent]);

  return transparent;
}

function LookbookCutout({
  entry,
  position,
  isDragging,
  isSelected,
  onPointerDown,
  onSelect,
  onRemove,
  onScaleChange,
  onRotateChange,
  onRotationSet,
}) {
  const { slot, item } = entry;
  const image = safeItemImage(item);
  const transparent = useImageTransparency(image, Boolean(item.imageHasAlpha));
  const [imageFailed, setImageFailed] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const cutoutRef = useRef(null);
  const rotationRef = useRef(null);

  useEffect(() => {
    setImageFailed(false);
  }, [image]);

  const controlsBelow = position.y < 14;
  const itemCenter = position.x + position.width / 2;
  const controlsAlign = itemCenter > 65 ? 'right' : itemCenter < 35 ? 'left' : 'center';

  function beginRotation(event) {
    if (event.button !== 0) return false;

    const article = cutoutRef.current;
    if (!article) return false;

    const rect = article.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const pointerAngle =
      (Math.atan2(event.clientY - centerY, event.clientX - centerX) * 180) /
      Math.PI;

    rotationRef.current = {
      pointerId: event.pointerId,
      centerX,
      centerY,
      pointerAngle,
      startRotation: position.rotation,
    };
    onSelect?.(item.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsRotating(true);
    return true;
  }

  function resetRotation() {
    rotationRef.current = null;
    setIsRotating(false);
  }

  function handleRotatePointerDown(event) {
    event.preventDefault();
    event.stopPropagation();
    beginRotation(event);
  }

  function handleCutoutPointerDown(event) {
    if (event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      beginRotation(event);
      return;
    }

    onPointerDown(event, item.id);
  }

  function handleRotatePointerMove(event) {
    const drag = rotationRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;

    event.preventDefault();

    const pointerAngle =
      (Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX) *
        180) /
      Math.PI;
    let delta = pointerAngle - drag.pointerAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    let nextRotation = drag.startRotation + delta;
    if (event.shiftKey) {
      nextRotation = Math.round(nextRotation / 15) * 15;
    }

    const normalized = ((nextRotation % 360) + 360) % 360;
    onRotationSet(item.id, normalized > 180 ? normalized - 360 : normalized);
  }

  function handleRotatePointerUp(event) {
    if (!rotationRef.current || event.pointerId !== rotationRef.current.pointerId) {
      return;
    }

    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    resetRotation();
  }

  if (!image || imageFailed) return null;

  return (
    <article
      ref={cutoutRef}
      className={cn(
        'lookbook-cutout',
        `lookbook-cutout--${slot.id}`,
        transparent ? 'is-cutout' : 'is-opaque',
        isDragging && 'is-dragging',
        isRotating && 'is-rotating',
        isSelected && 'is-selected',
        controlsBelow && 'is-controls-below',
        controlsAlign === 'right' && 'is-controls-right',
        controlsAlign === 'left' && 'is-controls-left',
      )}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        width: `${position.width}%`,
      }}
      role="group"
      aria-label={`${slot.label}: ${item.name}. Перетащите вещь, измените масштаб или поворот. Shift — вращение вокруг центра`}
      onPointerDown={handleCutoutPointerDown}
      onPointerMove={handleRotatePointerMove}
      onPointerUp={handleRotatePointerUp}
      onPointerCancel={handleRotatePointerUp}
      onLostPointerCapture={resetRotation}
    >
      <div
        className="lookbook-cutout__inner"
        style={{
          transform: `translate(0, 0) scale(${position.scale}) rotate(${position.rotation}deg)`,
        }}
      >
        <img
          src={image}
          alt={item.name}
          className="lookbook-cutout__image"
          draggable={false}
          onError={() => setImageFailed(true)}
        />
        <span className="lookbook-cutout__outline" aria-hidden="true" />
      </div>

      <button
        type="button"
        className="lookbook-cutout__rotate-handle"
        aria-label={`Повернуть вещь «${item.name}». Потяните мышкой, Shift — шаг 15°`}
        title="Потяните, чтобы повернуть. Shift — шаг 15°"
        onPointerDown={handleRotatePointerDown}
        onPointerMove={handleRotatePointerMove}
        onPointerUp={handleRotatePointerUp}
        onPointerCancel={handleRotatePointerUp}
        onLostPointerCapture={resetRotation}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <RotateCw aria-hidden="true" />
      </button>

      <div
        className="lookbook-cutout__controls lookbook-toolbar"
          role="toolbar"
          aria-label={`Управление вещью «${item.name}»`}
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="lookbook-cutout__control"
            disabled={position.scale <= 0.5}
            aria-label="Уменьшить вещь"
            title="Уменьшить"
            onClick={(event) => {
              event.stopPropagation();
              onScaleChange(item.id, -0.1);
            }}
          >
            −
          </button>
          <button
            type="button"
            className="lookbook-cutout__control"
            disabled={position.scale >= 1.6}
            aria-label="Увеличить вещь"
            title="Увеличить"
            onClick={(event) => {
              event.stopPropagation();
              onScaleChange(item.id, 0.1);
            }}
          >
            +
          </button>
          <span className="lookbook-cutout__control-sep" aria-hidden="true" />
          <button
            type="button"
            className="lookbook-cutout__control"
            aria-label="Повернуть влево на 15 градусов"
            title="Повернуть влево"
            onClick={(event) => {
              event.stopPropagation();
              onRotateChange(item.id, -15);
            }}
          >
            ↺
          </button>
          <button
            type="button"
            className="lookbook-cutout__control"
            aria-label="Повернуть вправо на 15 градусов"
            title="Повернуть вправо"
            onClick={(event) => {
              event.stopPropagation();
              onRotateChange(item.id, 15);
            }}
          >
            ↻
          </button>
          <span className="lookbook-cutout__control-sep" aria-hidden="true" />
          <button
            type="button"
            className="lookbook-cutout__control is-remove"
            aria-label={`Снять «${item.name}» с холста`}
            title="Снять с холста"
            onClick={(event) => {
              event.stopPropagation();
              onRemove(slot.id, item.id);
            }}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M2.25 2.25l7.5 7.5M9.75 2.25l-7.5 7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
      </div>
    </article>
  );
}

function StylistPanel({ analysis }) {
  const presentIds = new Set(analysis.presentSlots.map((entry) => entry.slot.id));

  return (
    <section className="stylist" aria-labelledby="stylist-title">
      <div className="stylist__head">
        <div>
          <p className="eyebrow">Локальный анализ</p>
          <h2 id="stylist-title">Разбор AI-стилиста</h2>
        </div>
        <span className="stylist__score-pill">AI</span>
      </div>

      {analysis.empty ? (
        <p className="stylist__empty">{analysis.recommendation}</p>
      ) : (
        <>
          <div className="stylist__summary">
            <div
              className="stylist__gauge"
              style={{ '--stylist-score': `${analysis.index * 3.6}deg` }}
              role="img"
              aria-label={`Индекс сочетаемости ${analysis.index}%`}
            >
              <span className="stylist__gauge-inner">
                <strong>{analysis.index}%</strong>
                <small>индекс</small>
              </span>
            </div>

            <div className="stylist__summary-body">
              <p className="stylist__index-label">{analysis.indexLabel}</p>
              <p className="stylist__palette-label">
                {analysis.paletteLabel} · {analysis.seasonLabel}
              </p>
              <div className="stylist__breakdown">
                {analysis.breakdown.map((metric) => (
                  <span key={metric.id} className="stylist__metric">
                    <span>{metric.label}</span>
                    <strong>{metric.value}%</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="stylist__section">
            <div className="stylist__section-head">
              <Palette aria-hidden="true" />
              <span>Палитра</span>
              <em>{analysis.palette.length}</em>
            </div>
            <div className="stylist__palette">
              {analysis.palette.map((color) => (
                <span
                  key={`${color.id}-${color.label}-${color.hex}`}
                  className="stylist__swatch"
                  title={`${color.label} · ${color.hex}`}
                >
                  <i style={{ background: color.hex }} />
                  {color.label}
                </span>
              ))}
            </div>
          </div>

          <div className="stylist__section">
            <div className="stylist__section-head">
              <Layers aria-hidden="true" />
              <span>Слои</span>
              <em>
                {presentIds.size}/{LOOKBOOK_SLOTS.length}
              </em>
            </div>
            <div className="stylist__slots">
              {LOOKBOOK_SLOTS.map((slot) => {
                const isPresent = presentIds.has(slot.id);
                return (
                  <span
                    key={slot.id}
                    className={cn('stylist__slot', isPresent && 'is-present')}
                  >
                    {isPresent ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                    {slot.shortLabel}
                  </span>
                );
              })}
            </div>
          </div>

          <p className="stylist__recommendation">{analysis.recommendation}</p>

          {analysis.occasion ? (
            <p className="stylist__occasion">
              <MapPin aria-hidden="true" />
              <span>
                <strong>{analysis.occasion.title}:</strong> {analysis.occasion.text}
              </span>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

export function LookbookBoardScreen({
  items,
  capsules,
  activeCapsule,
  look,
  positions,
  onPlaceItem,
  onRemoveItem,
  onApplyLook,
  onClear,
  onPositionsChange,
  onRequestPhoto,
}) {
  const [selectedCapsuleId, setSelectedCapsuleId] = useState(
    () => activeCapsule?.id ?? capsules[0]?.id ?? null,
  );
  const [draggingItemId, setDraggingItemId] = useState(null);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [canvasTone, setCanvasTone] = useState('studio');
  const boardRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (selectedCapsuleId && capsules.some((capsule) => capsule.id === selectedCapsuleId)) {
      return;
    }
    setSelectedCapsuleId(activeCapsule?.id ?? capsules[0]?.id ?? null);
  }, [activeCapsule, capsules, selectedCapsuleId]);

  useEffect(() => {
    function handlePointerMove(event) {
      const drag = dragRef.current;
      if (!drag) return;

      const board = boardRef.current;
      if (!board) return;

      const boardRect = board.getBoundingClientRect();
      if (boardRect.width === 0 || boardRect.height === 0) return;

      const rawX =
        ((event.clientX - boardRect.left - drag.offsetX) / boardRect.width) * 100;
      const rawY =
        ((event.clientY - boardRect.top - drag.offsetY) / boardRect.height) * 100;
      const maxX = Math.max(1, 100 - (drag.cardWidth / boardRect.width) * 100 - 1);
      const maxY = Math.max(1, 100 - (drag.cardHeight / boardRect.height) * 100 - 1);
      const x = Math.min(maxX, Math.max(1, rawX));
      const y = Math.min(maxY, Math.max(1, rawY));

      onPositionsChange((current) => ({
        ...current,
        [drag.itemId]: {
          ...(current?.[drag.itemId] ?? {}),
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
        },
      }));
    }

    function handlePointerUp() {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDraggingItemId(null);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [onPositionsChange]);

  const selectedCapsule =
    capsules.find((capsule) => capsule.id === selectedCapsuleId) ?? capsules[0] ?? null;

  const selectedCapsuleItems = useMemo(() => {
    if (!selectedCapsule || !Array.isArray(selectedCapsule.itemIds)) return [];
    return selectedCapsule.itemIds
      .map((id) => items.find((item) => item.id === id))
      .filter(Boolean);
  }, [items, selectedCapsule]);

  const photoItems = useMemo(
    () => items.filter((item) => Boolean(safeItemImage(item))),
    [items],
  );
  const itemsWithoutPhotoCount = items.length - photoItems.length;

  const selectedCapsulePhotoItems = useMemo(
    () => selectedCapsuleItems.filter((item) => Boolean(safeItemImage(item))),
    [selectedCapsuleItems],
  );

  const capsuleOutfit = useMemo(() => {
    try {
      return buildOutfits(selectedCapsulePhotoItems, null, [], 1)[0] ?? null;
    } catch (error) {
      console.warn('Не удалось собрать образ капсулы для доски:', error);
      return null;
    }
  }, [selectedCapsulePhotoItems]);

  const visibleLook = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const next = createEmptyLookbookLook();

    LOOKBOOK_SLOTS.forEach((slot) => {
      next[slot.id] = getLookbookSlotItemIds(look, slot.id).filter((itemId) => {
        const item = byId.get(itemId);
        return Boolean(item && safeItemImage(item));
      });
    });

    return next;
  }, [items, look]);

  const boardEntries = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const entries = [];

    LOOKBOOK_SLOTS.forEach((slot) => {
      getLookbookSlotItemIds(visibleLook, slot.id).forEach((itemId, index) => {
        const item = byId.get(itemId);
        if (item) entries.push({ slot, item, index });
      });
    });

    return entries;
  }, [items, visibleLook]);

  const filledSlotCount = useMemo(
    () => getFilledLookbookSlotCount(visibleLook),
    [visibleLook],
  );

  const analysis = useMemo(() => {
    try {
      return analyzeLookbook(visibleLook, items);
    } catch (error) {
      console.warn('AI-стилист не смог разобрать образ:', error);
      return FALLBACK_ANALYSIS;
    }
  }, [items, visibleLook]);

  const itemGroups = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        ...category,
        items: items.filter((item) => item.category === category.id),
      })).filter((group) => group.items.length > 0),
    [items],
  );

  function handlePointerDown(event, itemId) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const card = event.currentTarget;
    const inner = card.querySelector('.lookbook-cutout__inner') ?? card;
    const board = boardRef.current;
    if (!card || !board) return;

    const boardRect = board.getBoundingClientRect();
    const cardRect = inner.getBoundingClientRect();

    dragRef.current = {
      itemId,
      offsetX: event.clientX - cardRect.left,
      offsetY: event.clientY - cardRect.top,
      cardWidth: cardRect.width,
      cardHeight: cardRect.height,
    };
    setSelectedItemId(itemId);
    setDraggingItemId(itemId);
    event.preventDefault();
    event.stopPropagation();
  }

  function updateItemTransform(itemId, patch) {
    const item = items.find((entry) => entry.id === itemId);
    if (!item) return;

    const slotId = getLookbookSlot(item.category);
    if (!slotId) return;

    onPositionsChange((current) => {
      const slotIds = getLookbookSlotItemIds(look, slotId);
      const index = Math.max(0, slotIds.indexOf(itemId));
      const base = resolvePosition(slotId, itemId, index, current);

      return {
        ...current,
        [itemId]: {
          ...base,
          ...patch,
        },
      };
    });
  }

  function handleScaleChange(itemId, delta) {
    const item = items.find((entry) => entry.id === itemId);
    const slotId = item ? getLookbookSlot(item.category) : null;
    if (!slotId) return;
    const slotIds = getLookbookSlotItemIds(look, slotId);
    const index = Math.max(0, slotIds.indexOf(itemId));
    const base = resolvePosition(slotId, itemId, index, positions);
    const scale =
      Math.round(Math.min(1.6, Math.max(0.5, base.scale + delta)) * 10) / 10;
    updateItemTransform(itemId, { scale });
  }

  function handleRotateChange(itemId, delta) {
    const item = items.find((entry) => entry.id === itemId);
    const slotId = item ? getLookbookSlot(item.category) : null;
    if (!slotId) return;
    const slotIds = getLookbookSlotItemIds(look, slotId);
    const index = Math.max(0, slotIds.indexOf(itemId));
    const base = resolvePosition(slotId, itemId, index, positions);
    updateItemTransform(itemId, { rotation: base.rotation + delta });
  }

  function handleRotationSet(itemId, rotation) {
    if (!Number.isFinite(rotation)) return;
    updateItemTransform(itemId, {
      rotation: Math.min(180, Math.max(-180, Math.round(rotation))),
    });
  }

  function handleApplyCapsule() {
    if (!capsuleOutfit) return;

    const nextLook = applyItemsToLookbook(
      createEmptyLookbookLook(),
      outfitItems(capsuleOutfit),
    );
    onApplyLook(nextLook);
    onPositionsChange({});
    setSelectedItemId(null);
  }

  function handleClear() {
    onClear();
    onPositionsChange({});
    setSelectedItemId(null);
  }

  function handleItemClick(item) {
    if (!safeItemImage(item)) return;

    const slotId = getLookbookSlot(item.category);
    if (!slotId) return;

    const slotIds = getLookbookSlotItemIds(look, slotId);
    if (slotIds.includes(item.id)) {
      handleRemoveItem(slotId, item.id);
      return;
    }

    onPlaceItem(item);
  }

  function handleRemoveItem(slotId, itemId) {
    onRemoveItem(slotId, itemId);
    setSelectedItemId((current) => (current === itemId ? null : current));
  }

  return (
    <section aria-labelledby="lookbook-title">
      <div className="screen-head">
        <div className="screen-head__title-row">
          <h1
            id="lookbook-title"
            className="text-[38px] font-light tracking-[-0.01em] leading-none text-[#181818]"
          >
            Конструктор образов
          </h1>
          <p className="screen-head__counts">
            {filledSlotCount} из {LOOKBOOK_SLOTS.length} групп · {boardEntries.length}{' '}
            {pluralizeRu(boardEntries.length, 'вещь', 'вещи', 'вещей')}
          </p>
        </div>
        <p>
          Собирайте флэтлей из вещей с фото: переносите их на студийный холст,
          накладывайте слоями и читайте живой разбор AI-стилиста.
        </p>
      </div>

      <div className="lookbook__layout">
        <aside className="lookbook__panel" aria-label="Сборка образа на холсте">
          <section className="lookbook__card">
            <div className="lookbook__card-head">
              <div>
                <p className="eyebrow">Готовый образ</p>
                <h2>Из капсулы</h2>
              </div>
              <LayoutGrid className="size-4 text-[#162238]" aria-hidden="true" />
            </div>

            {capsules.length === 0 ? (
              <p className="lookbook__empty-note">
                Создайте капсулу и добавьте в неё вещи — здесь появится готовый образ,
                который можно перенести на холст в один клик.
              </p>
            ) : (
              <>
                <div className="lookbook-capsules" role="tablist" aria-label="Капсулы">
                  {capsules.map((capsule) => (
                    <button
                      key={capsule.id}
                      type="button"
                      role="tab"
                      aria-selected={selectedCapsule?.id === capsule.id}
                      className={cn(
                        'lookbook-capsule-chip',
                        selectedCapsule?.id === capsule.id && 'is-active',
                      )}
                      onClick={() => setSelectedCapsuleId(capsule.id)}
                    >
                      {capsule.name}
                      <span>{capsule.itemIds.length}</span>
                    </button>
                  ))}
                </div>

                {selectedCapsule ? (
                  capsuleOutfit ? (
                    <div className="lookbook-outfit">
                      <p className="lookbook-outfit__title">{capsuleOutfit.note}</p>
                      <div className="lookbook-outfit__items">
                        {outfitItems(capsuleOutfit).map((item) => (
                          <Badge
                            key={item.id}
                            variant="outline"
                            className="gap-1.5 rounded-full border-[#E5E5E2] bg-white px-2.5 py-0.5 text-[11px] font-normal text-[#181818]"
                          >
                            <span
                              className="color-dot color-dot--sm"
                              style={{ background: safeItemColorHex(item) }}
                            />
                            {item.name}
                          </Badge>
                        ))}
                      </div>
                      <Button
                        type="button"
                        className="mt-3 w-full"
                        onClick={handleApplyCapsule}
                      >
                        <LayoutGrid />
                        На доску
                      </Button>
                    </div>
                  ) : (
                    <p className="lookbook__empty-note">
                      {selectedCapsuleItems.length === 0
                        ? 'В этой капсуле пока нет вещей. Добавьте их на экране «Капсула».'
                        : selectedCapsulePhotoItems.length === 0
                          ? 'В капсуле нет вещей с фото — на холст попадают только вырезанные вещи.'
                          : 'Для готового образа не хватает топа или рубашки/свитера, низа и обуви подходящего сезона среди вещей с фото.'}
                    </p>
                  )
                ) : null}
              </>
            )}
          </section>

          <section className="lookbook__card">
            <div className="lookbook__card-head">
              <div>
                <p className="eyebrow">Гардероб</p>
                <h2>Добавить вещь</h2>
              </div>
              <Badge
                variant="secondary"
                className="border border-[#E5E5E2] bg-white text-[#162238]"
              >
                {photoItems.length} с фото
              </Badge>
            </div>

            <p className="lookbook__note">
              На холст попадают только вещи с фото: вырезанные PNG получают тень по
              контуру, обычные фото — мягкую карточку со скруглением.
              {itemsWithoutPhotoCount > 0
                ? ` Ещё у ${itemsWithoutPhotoCount} вещей фото пока нет — добавьте его, чтобы использовать вещь в коллаже.`
                : ''}
            </p>

            {items.length === 0 ? (
              <p className="lookbook__empty-note">
                В гардеробе пока нет вещей. Добавьте первую вещь — она сразу появится
                здесь.
              </p>
            ) : (
              <div className="lookbook-groups">
                {itemGroups.map((group) => (
                  <div key={group.id} className="lookbook-category">
                    <p className="lookbook-category__title">{group.label}</p>
                    <div className="lookbook-items">
                      {group.items.map((item) => {
                        const slotId = getLookbookSlot(item.category);
                        const isPlaced = Boolean(
                          slotId && getLookbookSlotItemIds(look, slotId).includes(item.id),
                        );
                        const image = safeItemImage(item);
                        const slotLabel = slotId
                          ? LOOKBOOK_SLOT_MAP[slotId]?.shortLabel
                          : getCategoryLabel(item.category);

                        if (!image) {
                          return (
                            <div
                              key={item.id}
                              className="lookbook-item lookbook-item--no-photo"
                            >
                              <span
                                className="color-dot color-dot--sm lookbook-item__dot"
                                style={{ background: safeItemColorHex(item) }}
                                aria-hidden="true"
                              />
                              <span className="lookbook-item__body">
                                <span className="lookbook-item__name">{item.name}</span>
                                <span className="lookbook-item__meta">
                                  {slotLabel}
                                  <span className="lookbook-item__need-photo">
                                    Нужно фото
                                  </span>
                                </span>
                              </span>
                              <button
                                type="button"
                                className="lookbook-item__photo-btn"
                                disabled={!onRequestPhoto}
                                title={`Добавить фото для «${item.name}»`}
                                aria-label={`Добавить фото для «${item.name}»`}
                                onClick={() => onRequestPhoto?.(item)}
                              >
                                <ImagePlus aria-hidden="true" />
                                Фото
                              </button>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={cn('lookbook-item', isPlaced && 'is-placed')}
                            aria-pressed={isPlaced}
                            title={
                              isPlaced
                                ? `Убрать «${item.name}» с холста`
                                : `Поставить «${item.name}» на холст`
                            }
                            onClick={() => handleItemClick(item)}
                          >
                            <img
                              src={image}
                              alt=""
                              className="lookbook-item__thumb lookbook-item__thumb--cutout"
                            />
                            <span className="lookbook-item__body">
                              <span className="lookbook-item__name">{item.name}</span>
                              <span className="lookbook-item__meta">{slotLabel}</span>
                            </span>
                            {isPlaced ? (
                              <Check className="size-3.5 shrink-0 text-[#162238]" />
                            ) : (
                              <Plus className="size-3.5 shrink-0 text-[#9AA3B2]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <div className="lookbook__main">
          <div className="lookbook__board">
            <div className="lookbook__board-head">
              <div>
                <h2>Студийный холст</h2>
              </div>

              <div className="lookbook__board-actions">
                <div
                  className="lookbook-canvas-tones"
                  role="group"
                  aria-label="Фон холста"
                >
                  {CANVAS_TONES.map((tone) => (
                    <div
                      key={tone.id}
                      className={cn(
                        'lookbook-canvas-tone-wrap',
                        `lookbook-canvas-tone-wrap--${tone.id}`,
                      )}
                    >
                      <button
                        type="button"
                        className={cn(
                          'lookbook-canvas-tone',
                          `lookbook-canvas-tone--${tone.id}`,
                          canvasTone === tone.id && 'is-active',
                        )}
                        style={{ '--tone-color': tone.color }}
                        aria-label={tone.hint}
                        aria-pressed={canvasTone === tone.id}
                        title={tone.hint}
                        onClick={() => setCanvasTone(tone.id)}
                      />
                      <span
                        className="lookbook-canvas-tone__tooltip"
                        role="tooltip"
                        aria-hidden="true"
                      >
                        {tone.hint}
                      </span>
                    </div>
                  ))}
                </div>

                <Badge
                  variant="secondary"
                  className="hidden border border-[#E5E5E2] bg-white text-[#162238] sm:inline-flex"
                >
                  {filledSlotCount}/{LOOKBOOK_SLOTS.length}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={boardEntries.length === 0}
                  onClick={handleClear}
                >
                  <Eraser />
                  Очистить холст
                </Button>
              </div>
            </div>

            <div
              ref={boardRef}
              className={cn(
                'lookbook-canvas',
                `lookbook-canvas--${canvasTone}`,
                draggingItemId && 'is-dragging',
              )}
              aria-label="Студийный холст образа"
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) setSelectedItemId(null);
              }}
            >
              {boardEntries.length === 0 ? (
                <div className="lookbook-empty">
                  <span className="lookbook-empty__mark">
                    <Sparkles aria-hidden="true" />
                  </span>
                  <p className="lookbook-empty__title">Холст пока пуст</p>
                  <p className="lookbook-empty__text">
                    Нажмите вещь с фото в левой колонке или перенесите готовый образ
                    из капсулы.
                  </p>
                </div>
              ) : (
                boardEntries.map((entry) => {
                  const position = resolvePosition(
                    entry.slot.id,
                    entry.item.id,
                    entry.index,
                    positions,
                  );
                  return (
                    <LookbookCutout
                      key={`${entry.slot.id}-${entry.item.id}`}
                      entry={entry}
                      position={position}
                      isDragging={draggingItemId === entry.item.id}
                      isSelected={selectedItemId === entry.item.id}
                      onPointerDown={handlePointerDown}
                      onSelect={setSelectedItemId}
                      onRemove={handleRemoveItem}
                      onScaleChange={handleScaleChange}
                      onRotateChange={handleRotateChange}
                      onRotationSet={handleRotationSet}
                    />
                  );
                })
              )}
            </div>

            <p
              className={cn(
                'lookbook__hint',
                canvasTone === 'dark' && 'lookbook__hint--dark',
              )}
            >
              <Move aria-hidden="true" />
              Перетаскивайте вещь мышкой / тачпадом, крутите с зажатым Shift
              или с помощью кнопки вращения, меняйте масштаб через мини-панель.
            </p>
          </div>

          <StylistPanel analysis={analysis} />
        </div>
      </div>
    </section>
  );
}
