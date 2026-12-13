import { useRef, useState } from 'react';
import { ArrowRight, KeyRound } from 'lucide-react';

import { Button } from './ui/button.jsx';
import { Input } from './ui/input.jsx';
import { Label } from './ui/label.jsx';

// Экран восстановления: Supabase присылает ссылку с PASSWORD_RECOVERY,
// клиент ловит событие и показывает эту форму. Новый пароль сохраняется
// через supabase.auth.updateUser({ password }).
export function PasswordRecoveryScreen({ onSubmit, onCancel }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordRef = useRef(null);
  const confirmationRef = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setError('');
    setIsSubmitting(true);

    try {
      const result = await onSubmit({ password, confirmation });
      if (!result?.ok) {
        setError(result?.error ?? 'Не удалось сохранить пароль');
        if (result?.field === 'confirmation') confirmationRef.current?.focus();
        else passwordRef.current?.focus();
      }
    } catch (submitError) {
      setError(submitError?.message ?? 'Не удалось сохранить пароль');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth__inner">
        <div className="auth__brand">
          <h1 className="auth__brand-title">Цифровой гардероб</h1>
          <p className="auth__brand-text">
            Ссылка из письма подтверждена. Осталось задать новый пароль — и гардероб
            снова откроется.
          </p>
        </div>

        <div className="auth__card">
          <div className="auth__card-head">
            <p className="eyebrow">Восстановление доступа</p>
            <h2 className="auth__card-title">Новый пароль</h2>
            <p className="auth__card-subtitle">
              Пароль должен быть не короче 6 символов.
            </p>
          </div>

          <form className="auth__form" onSubmit={handleSubmit} noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="recovery-password">Новый пароль</Label>
              <Input
                id="recovery-password"
                ref={passwordRef}
                type="password"
                value={password}
                autoComplete="new-password"
                autoFocus
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Не короче 6 символов"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="recovery-confirmation">Повторите пароль</Label>
              <Input
                id="recovery-confirmation"
                ref={confirmationRef}
                type="password"
                value={confirmation}
                autoComplete="new-password"
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Ещё раз"
              />
            </div>

            {error ? (
              <p className="auth__error" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="auth__submit" disabled={isSubmitting}>
              <KeyRound />
              {isSubmitting ? 'Сохраняем…' : 'Сохранить новый пароль'}
              <ArrowRight />
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="auth__demo"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Выйти и вернуться ко входу
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
