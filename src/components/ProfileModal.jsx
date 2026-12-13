import { useRef, useState } from 'react';
import { Camera, Check, Mail, ShieldCheck } from 'lucide-react';
import { getItemImage } from '../data/meta.js';
import { GENDERS, getProviderLabel } from '../lib/auth.js';
import { Button } from './ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.jsx';
import { Input } from './ui/input.jsx';
import { Label } from './ui/label.jsx';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';

function formatMemberSince(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function ProfileModal({ user, items, capsules, onSave, onClose }) {
  const [name, setName] = useState(user.name);
  const [gender, setGender] = useState(user.gender);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const nameRef = useRef(null);

  const photoCount = items.filter((item) => Boolean(getItemImage(item))).length;
  const initial = user.name.trim().charAt(0).toUpperCase() || '?';

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;

    setError('');
    setIsSaving(true);

    try {
      const result = await onSave({ name, gender });
      if (!result?.ok) {
        setError(result?.error ?? 'Не удалось сохранить профиль');
        nameRef.current?.focus();
        return;
      }

      onClose();
    } catch (submitError) {
      setError(submitError?.message ?? 'Не удалось сохранить профиль');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <p className="eyebrow">Личный кабинет</p>
          <DialogTitle className="text-2xl font-semibold tracking-[-0.02em]">
            Мой профиль
          </DialogTitle>
        </DialogHeader>

        <div className="profile-hero">
          <span className="profile-hero__avatar" aria-hidden="true">
            {initial}
          </span>
          <div className="profile-hero__body">
            <p className="profile-hero__name">{user.name}</p>
            <p className="profile-hero__email">
              <Mail className="size-3.5" />
              <span className="truncate">
                {user.email || 'Анонимный демо-профиль без email'}
              </span>
            </p>
          </div>
          <span className="profile-hero__provider">
            {getProviderLabel(user.provider)}
          </span>
        </div>

        <form className="profile-form" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-name">Имя</Label>
            <Input
              id="profile-name"
              ref={nameRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError('');
              }}
              placeholder="Ваше имя"
              maxLength={40}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Пол</Label>
            <ToggleGroup
              type="single"
              value={gender ?? ''}
              onValueChange={(value) => {
                if (value) {
                  setGender(value);
                  if (error) setError('');
                }
              }}
              className="auth__gender"
              aria-label="Пол пользователя"
            >
              {GENDERS.map((option) => (
                <ToggleGroupItem
                  key={option.id}
                  value={option.id}
                  className="auth__gender-item"
                >
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="field-hint field-hint--calm">
              Пол сохраняется в профиле и виден в шапке.
            </p>
          </div>

          {error ? (
            <p className="auth__error" role="alert">
              {error}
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
            <Button type="submit" disabled={isSaving}>
              <Check />
              {isSaving ? 'Сохраняем…' : 'Сохранить'}
            </Button>
          </DialogFooter>
        </form>

        <section className="profile-stats" aria-label="Статистика профиля">
          <div className="profile-stats__head">
            <h3>Гардероб в цифрах</h3>
            <span className="profile-stats__since">
              с {formatMemberSince(user.createdAt)}
            </span>
          </div>

          <div className="profile-stats__grid">
            <div className="profile-stat">
              <span className="profile-stat__value">{items.length}</span>
              <span className="profile-stat__label">вещей</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__value">{capsules.length}</span>
              <span className="profile-stat__label">капсул</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__value">{photoCount}</span>
              <span className="profile-stat__label">
                <Camera className="size-3" />
                с фото
              </span>
            </div>
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs leading-snug text-[#525866]">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            Профиль, вещи и капсулы хранятся в Supabase. Фотографии лежат в
            приватном Storage bucket item-photos и открываются по временным
            signed URL.
          </p>
        </section>
      </DialogContent>
    </Dialog>
  );
}
