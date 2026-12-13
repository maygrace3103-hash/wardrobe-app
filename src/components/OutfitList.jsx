import { LayoutGrid } from 'lucide-react';
import { getItemColor, getItemImage } from '../data/meta.js';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';

// Порядок плашек в образе — строго сверху вниз.
const OUTFIT_ITEM_ORDER = {
  outerwear: 0,
  shirts_sweaters: 1,
  tops: 2,
  bottom: 3,
  shoes: 4,
  accessory: 5,
};

function capitalize(text) {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function OutfitList({ outfits, emptyText, onAddToBoard }) {
  if (outfits.length === 0) {
    return <p className="empty">{emptyText}</p>;
  }

  return (
    <ul className="outfit-list">
      {outfits.map((outfit) => {
        const slots = [
          outfit.slots.foundation,
          outfit.slots.mid,
          outfit.slots.outer,
          outfit.slots.bottom,
          outfit.slots.shoes,
          outfit.slots.accessory,
        ]
          .filter(Boolean)
          .sort(
            (a, b) =>
              (OUTFIT_ITEM_ORDER[a.category] ?? 9) - (OUTFIT_ITEM_ORDER[b.category] ?? 9),
          );
        const hasPhoto = slots.some((item) => Boolean(getItemImage(item)));

        return (
          <li key={outfit.id} className="outfit">
            <p className="outfit__title">{capitalize(outfit.note)}</p>
            <div className="outfit__slots">
              {slots.map((item) => (
                <Badge
                  key={item.id}
                  variant="outline"
                  className="gap-1.5 rounded-full border-[#E5E5E2] bg-white px-2.5 py-0.5 text-[13px] font-normal text-[#181818]"
                >
                  <span
                    className="color-dot color-dot--sm"
                    style={{ background: getItemColor(item).hex }}
                  />
                  {item.name}
                </Badge>
              ))}
            </div>
            {onAddToBoard ? (
              <div className="outfit__actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasPhoto}
                  title={
                    hasPhoto
                      ? 'Открыть образ в конструкторе'
                      : 'Чтобы перенести образ на доску, добавьте фото хотя бы одной вещи'
                  }
                  onClick={() => onAddToBoard(outfit)}
                >
                  <LayoutGrid />
                  На доску
                </Button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
