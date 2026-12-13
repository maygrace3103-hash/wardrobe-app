import { useRef, useState } from 'react';
import { Camera, Check, Mail, ShieldCheck } from 'lucide-react';
import { getItemImage } from '../data/meta.js';
import { GENDERS, getProviderLabel } from '../lib/auth.js';
import { getStorageUsage } from '../lib/storage.js';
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

const STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} МБ`;
}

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
  const [usage] = useState(() => getStorageUsage());
  const nameRef = useRef(null);

  const photoCount = items.filter((item) => Boolean(getItemImage(item))).length;
  const storagePercent = Math.min(
    100,
    Math.round((usage.bytes / STORAGE_QUOTA_BYTES) * 1000) / 10,
  );
  const initial = user.name.trim().charAt(0).toUpperCase() || '?';

  function handleSubmit(event) {
    event.preventDefault();

    const result = onSave({ name, gender });
    if (!result?.ok) {
      setError(result?.error ?? 'Не удалось сохранить профиль');
      nameRef.current?.focus();
      return;
    }

    onClose();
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
              <span className="truncate">{user.email}</span>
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
              value={gender}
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
            <Button type="button" variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit">
              <Check />
              Сохранить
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
            <div className="profile-stat">
              <span className="profile-stat__value">{formatBytes(usage.bytes)}</span>
              <span className="profile-stat__label">в localStorage</span>
            </div>
          </div>

          <div className="profile-storage">
            <div className="profile-storage__bar" aria-hidden="true">
              <span style={{ width: `${Math.max(storagePercent, 1.5)}%` }} />
            </div>
            <p className="profile-storage__note">
              <ShieldCheck className="size-3.5" />
              Занято {storagePercent.toString().replace('.', ',')}% от ~5 МБ браузерного
              хранилища
            </p>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
