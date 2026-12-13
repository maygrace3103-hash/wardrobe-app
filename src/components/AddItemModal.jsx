import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import {
  CATEGORIES,
  COLORS,
  CONCRETE_SEASON_IDS,
  CONCRETE_SEASONS,
  CUSTOM_COLOR_ID,
  CUSTOM_COLOR_STYLES,
  DEFAULT_CUSTOM_COLOR,
  customColorHex,
  findCustomColorPreset,
  getItemColors,
  getItemImage,
  getItemSeasons,
} from '../data/meta.js';
import { compressImageFile } from '../lib/imageUtils.js';
import { Button } from './ui/button.jsx';
import { Checkbox } from './ui/checkbox.jsx';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.jsx';
import { Input } from './ui/input.jsx';
import { Label } from './ui/label.jsx';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.jsx';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';

export function AddItemModal({ item = null, onClose, onSubmit }) {
  const isEditing = Boolean(item);

  const [name, setName] = useState(() => item?.name ?? '');
  const [category, setCategory] = useState(() => item?.category ?? 'tops');
  const [colors, setColors] = useState(() =>
    item ? getItemColors(item).map((color) => color.id) : [],
  );
  const [seasons, setSeasons] = useState(() => (item ? getItemSeasons(item) : []));
  const [customName, setCustomName] = useState(
    () => item?.customColor?.name ?? DEFAULT_CUSTOM_COLOR.name,
  );
  const [customStyle, setCustomStyle] = useState(
    () => item?.customColor?.style ?? DEFAULT_CUSTOM_COLOR.style,
  );
  const [customHue, setCustomHue] = useState(
    () => item?.customColor?.hue ?? DEFAULT_CUSTOM_COLOR.hue,
  );
  const [imageDataUrl, setImageDataUrl] = useState(() => getItemImage(item));
  const [imageRemoved, setImageRemoved] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [backgroundRemovalNotice, setBackgroundRemovalNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [imageError, setImageError] = useState('');
  const [error, setError] = useState('');
  const nameRef = useRef(null);
  const customNameRef = useRef(null);
  const photoInputRef = useRef(null);
  const sourcePhotoRef = useRef(null);
  const photoRequestRef = useRef(0);

  const isCustomColor = colors.includes(CUSTOM_COLOR_ID);
  const allSeasonsSelected = CONCRETE_SEASON_IDS.every((seasonId) =>
    seasons.includes(seasonId),
  );

  const customHex = customColorHex(customHue, customStyle);
  const customStyleLabel = CUSTOM_COLOR_STYLES.find((s) => s.id === customStyle)?.label ?? '';

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    if (isCustomColor) customNameRef.current?.focus();
  }, [isCustomColor]);

  function clearError() {
    if (error) setError('');
  }

  // Словарь узнаёт название — подставляем оттенок и насыщенность, дальше их можно менять.
  function handleCustomNameChange(value) {
    setCustomName(value);
    clearError();

    const preset = findCustomColorPreset(value);
    if (preset) {
      setCustomStyle(preset.style);
      setCustomHue(preset.hue);
    }
  }

  function handleToggleAllSeasons() {
    setSeasons(allSeasonsSelected ? [] : [...CONCRETE_SEASON_IDS]);
    clearError();
  }

  async function processPhotoFile(file, withBackgroundRemoval) {
    const requestId = photoRequestRef.current + 1;
    photoRequestRef.current = requestId;
    setIsProcessingImage(true);
    setImageError('');
    setBackgroundRemovalNotice('');

    try {
      const compressed = await compressImageFile(file, {
        removeBackground: withBackgroundRemoval,
      });
      if (requestId !== photoRequestRef.current) return;

      setImageDataUrl(compressed);
      setImageRemoved(false);

      // Если фон не удалось выделить, функция вернула JPEG: подскажем, что
      // можно снять галочку и сохранить исходное фото.
      if (
        withBackgroundRemoval &&
        compressed.startsWith('data:image/jpeg')
      ) {
        setBackgroundRemovalNotice(
          'Фон не удалён: он слишком сложный или неоднородный. Снимите галочку, чтобы оставить фото как есть.',
        );
      }
    } catch (photoError) {
      if (requestId !== photoRequestRef.current) return;
      setImageError(photoError?.message ?? 'Не удалось загрузить фото');
    } finally {
      if (requestId === photoRequestRef.current) setIsProcessingImage(false);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    sourcePhotoRef.current = file;
    await processPhotoFile(file, removeBackground);
  }

  async function handleBackgroundToggle(checked) {
    const nextValue = Boolean(checked);
    setRemoveBackground(nextValue);

    // Переключатель меняет уже выбранное фото: перечитываем исходный файл,
    // а не применяем порог к уменьшенному JPEG/PNG.
    if (!sourcePhotoRef.current || isProcessingImage) return;
    await processPhotoFile(sourcePhotoRef.current, nextValue);
  }

  function handleRemovePhoto() {
    photoRequestRef.current += 1;
    sourcePhotoRef.current = null;
    setImageDataUrl(null);
    setImageRemoved(true);
    setImageError('');
    setBackgroundRemovalNotice('');
    setIsProcessingImage(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSaving) return;

    if (isProcessingImage) {
      setError('Дождитесь окончания обработки фото');
      return;
    }

    if (!name.trim()) {
      setError('Введите название вещи');
      nameRef.current?.focus();
      return;
    }

    if (seasons.length === 0) {
      setError('Выберите хотя бы один сезон');
      return;
    }

    if (colors.length === 0) {
      setError('Выберите хотя бы один цвет');
      return;
    }

    if (isCustomColor && !customName.trim()) {
      setError('Введите название своего цвета');
      customNameRef.current?.focus();
      return;
    }

    setError('');
    setIsSaving(true);

    try {
      // onSubmit ждёт ответа Supabase: сначала фото уходит в Storage,
      // затем строка в таблицу items. При ошибке форма остаётся заполненной.
      const result = await onSubmit({
        name,
        category,
        colors,
        seasons,
        imageDataUrl,
        removeImage: imageRemoved,
        ...(isCustomColor
          ? { customColor: { name: customName, hue: customHue, style: customStyle } }
          : {}),
      });

      if (!result?.ok) {
        setError(result?.error ?? 'Не удалось сохранить вещь. Попробуйте ещё раз');
      }
    } catch (submitError) {
      setError(
        submitError?.message ?? 'Не удалось сохранить вещь. Попробуйте ещё раз',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <p className="eyebrow">Гардероб</p>
          <DialogTitle>{isEditing ? 'Редактировать вещь' : 'Новая вещь'}</DialogTitle>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="add-item-name">Название</Label>
            <Input
              id="add-item-name"
              ref={nameRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearError();
              }}
              placeholder="Например, серый кардиган"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Категория</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-full" aria-label="Категория">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="item-photo">
            <div className="item-photo__head">
              <Label>Фото вещи</Label>
              <span className="field-hint field-hint--calm">
                450×450 · JPG / PNG / WebP
              </span>
            </div>

            <div className="item-photo__row">
              <div
                className="item-photo__preview item-photo__preview--checker"
                aria-hidden={!imageDataUrl}
              >
                {imageDataUrl ? (
                  <img src={imageDataUrl} alt="" className="item-photo__image" />
                ) : (
                  <span className="item-photo__placeholder">
                    <ImagePlus className="size-5" />
                    Без фото
                  </span>
                )}
              </div>

              <div className="item-photo__actions">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handlePhotoChange}
                  tabIndex={-1}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isProcessingImage}
                  onClick={() => photoInputRef.current?.click()}
                >
                  {isProcessingImage ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Сжимаем…
                    </>
                  ) : (
                    <>
                      <ImagePlus />
                      {imageDataUrl ? 'Заменить фото' : 'Загрузить фото'}
                    </>
                  )}
                </Button>
                {imageDataUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-[#525866]"
                    onClick={handleRemovePhoto}
                  >
                    Убрать фото
                  </Button>
                ) : null}
                <p className="field-hint field-hint--calm">
                  Поддерживаются JPG, PNG и WebP. Фото сжимается в браузере и
                  загружается в приватное хранилище Supabase при сохранении.
                  Ровный светлый фон можно удалить автоматически — тогда фото
                  сохранится как прозрачный PNG для коллажа.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E1DD] bg-white px-3 py-2.5">
              <Checkbox
                id="remove-background"
                className="mt-0.5"
                checked={removeBackground}
                onCheckedChange={handleBackgroundToggle}
                disabled={isProcessingImage}
              />
              <div className="flex flex-col gap-0.5">
                <Label
                  htmlFor="remove-background"
                  className="cursor-pointer text-[13px] font-medium text-[#181818]"
                >
                  Удалить однотонный фон
                </Label>
                <p className="text-[11px] leading-snug text-[#525866]">
                  Убирает ровный белый или светло-серый фон по краям и делает
                  края мягкими. Если фон пёстрый или сложный, снимите галочку.
                </p>
              </div>
            </div>

            {backgroundRemovalNotice ? (
              <p className="text-xs leading-snug text-[#525866]" role="status">
                {backgroundRemovalNotice}
              </p>
            ) : null}

            {imageError ? (
              <p className="text-sm text-destructive" role="alert">
                {imageError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Сезоны</Label>
            <div className="add-item__season-row">
              <ToggleGroup
                type="multiple"
                value={seasons}
                onValueChange={(value) => {
                  setSeasons(value);
                  clearError();
                }}
                className="picker-chips add-item__chips my-0 flex-wrap justify-start"
                aria-label="Сезоны вещи"
              >
                {CONCRETE_SEASONS.map((option) => (
                  <ToggleGroupItem
                    key={option.id}
                    value={option.id}
                    className="rounded-full"
                  >
                    {option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Button
                type="button"
                size="sm"
                variant={allSeasonsSelected ? 'default' : 'outline'}
                className="add-item__season-all rounded-full"
                aria-pressed={allSeasonsSelected}
                onClick={handleToggleAllSeasons}
              >
                Внесезон
              </Button>
            </div>
            <p className="field-hint field-hint--calm mt-3">
              Можно выбрать несколько вариантов.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Цвета</Label>
            <ToggleGroup
              type="multiple"
              value={colors}
              onValueChange={(value) => {
                setColors(value);
                clearError();
              }}
              className="picker-chips add-item__chips my-0 flex-wrap justify-start"
              aria-label="Цвета вещи"
            >
              {COLORS.map((option) => (
                <ToggleGroupItem
                  key={option.id}
                  value={option.id}
                  className="add-item__color-option rounded-full"
                >
                  <span
                    className="color-dot color-dot--sm"
                    style={{ background: option.hex }}
                    aria-hidden="true"
                  />
                  {option.label}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value={CUSTOM_COLOR_ID} className="rounded-full">
                + Свой цвет
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="field-hint field-hint--calm mt-3">
              Можно выбрать несколько вариантов.
            </p>
          </div>

          {isCustomColor ? (
            <div className="custom-color">
              <div className="custom-color__name-row">
                <span
                  className="custom-color__preview"
                  style={{ background: customHex }}
                  aria-hidden="true"
                />
                <div className="custom-color__name-field flex flex-col gap-1.5">
                  <Label htmlFor="custom-color-name">Название цвета</Label>
                  <Input
                    id="custom-color-name"
                    ref={customNameRef}
                    value={customName}
                    onChange={(event) => handleCustomNameChange(event.target.value)}
                    placeholder="Например, бургунди, тауп, пыльная мята"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Насыщенность</Label>
                <ToggleGroup
                  type="single"
                  value={customStyle}
                  onValueChange={(value) => {
                    if (value) setCustomStyle(value);
                  }}
                  className="picker-chips my-0 flex-wrap justify-start"
                  aria-label="Насыщенность цвета"
                >
                  {CUSTOM_COLOR_STYLES.map((option) => (
                    <ToggleGroupItem
                      key={option.id}
                      value={option.id}
                      className="rounded-full"
                    >
                      {option.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              <p className="field-hint">
                {customName.trim() || 'Свой цвет'} · {customStyleLabel.toLowerCase()}
              </p>
            </div>
          ) : null}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          {isSaving ? (
            <p
              className="flex items-center gap-2 text-sm text-[#525866]"
              role="status"
            >
              <Loader2 className="size-4 animate-spin" />
              Загружаем фото и сохраняем на сервере…
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={isProcessingImage || isSaving}>
              {isSaving
                ? 'Сохраняем…'
                : isEditing
                  ? 'Сохранить изменения'
                  : 'Добавить вещь'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
