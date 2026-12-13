import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Mail, Sparkles } from 'lucide-react';

import { GENDERS } from '../lib/auth.js';
import { cn } from '../lib/utils.js';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs.jsx';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group.jsx';

function GenderPicker({ value, onChange, ariaLabel }) {
  return (
    <ToggleGroup
      type="single"
      value={value ?? ''}
      onValueChange={(nextValue) => {
        if (nextValue) onChange(nextValue);
      }}
      className="auth__gender"
      aria-label={ariaLabel}
    >
      {GENDERS.map((option) => {
        const isSelected = value === option.id;

        return (
          <ToggleGroupItem
            key={option.id}
            value={option.id}
            className={cn(
              'auth__gender-item',
              isSelected && 'is-selected bg-[#162238] text-white border-[#162238]',
            )}
          >
            {option.label}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

// Экран входа и регистрации в стиле Studio Lookbook: белое полотно,
// прохладная студийная карточка #F0F2F6 и акценты Rhode Navy #162238.
// Авторизацию, письма и восстановление пароля выполняет Supabase Auth.
export function AuthScreen({
  onLogin,
  onRegister,
  onResetPassword,
  onDemoLogin,
}) {
  const [mode, setMode] = useState('login');
  const [resetMode, setResetMode] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerGender, setRegisterGender] = useState(null);
  const [resetEmail, setResetEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const resetEmailRef = useRef(null);

  const isRegister = mode === 'register';

  let cardEyebrow = 'С возвращением';
  let cardTitle = 'Войдите в гардероб';
  let cardSubtitle = 'Продолжите работу со своим гардеробом и капсулами.';

  if (isRegister) {
    cardEyebrow = 'Новый профиль';
    cardTitle = 'Создайте профиль';
    cardSubtitle =
      'Имя, email и пол нужны для личного гардероба и профиля в приложении.';
  } else if (resetMode) {
    cardEyebrow = 'Восстановление доступа';
    cardTitle = 'Забыли пароль?';
    cardSubtitle =
      'Укажите email — Supabase пришлёт ссылку, по которой можно задать новый пароль.';
  }

  function focusField(field) {
    if (field === 'name') nameRef.current?.focus();
    if (field === 'email') emailRef.current?.focus();
    if (field === 'password') passwordRef.current?.focus();
  }

  function clearMessages() {
    setError('');
    setNotice('');
  }

  function switchMode(nextMode) {
    if (nextMode === mode) return;

    if (nextMode === 'register') {
      setRegisterName('');
      setRegisterEmail('');
      setRegisterPassword('');
      setRegisterGender(null);
    }

    setResetMode(false);
    setMode(nextMode);
    clearMessages();
  }

  function openResetMode() {
    setResetMode(true);
    setResetEmail(loginEmail);
    clearMessages();
  }

  function closeResetMode() {
    setResetMode(false);
    clearMessages();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    clearMessages();
    setIsSubmitting(true);

    try {
      if (resetMode) {
        const result = await onResetPassword({ email: resetEmail });
        if (!result?.ok) {
          setError(result?.error ?? 'Не удалось отправить письмо');
          if (result?.field === 'email') resetEmailRef.current?.focus();
          return;
        }

        setNotice(
          `Письмо со ссылкой отправлено на ${resetEmail.trim()}. Проверьте почту и перейдите по ссылке.`,
        );
        return;
      }

      if (isRegister) {
        const result = await onRegister({
          name: registerName,
          email: registerEmail,
          password: registerPassword,
          gender: registerGender,
        });

        if (!result?.ok) {
          setError(result?.error ?? 'Не удалось создать профиль');
          if (result?.field) focusField(result.field);
          return;
        }

        if (result.needsConfirmation) {
          setNotice(
            `Аккаунт создан. Мы отправили письмо на ${result.email} — подтвердите email и войдите.`,
          );
          setMode('login');
          setLoginEmail(result.email);
          setRegisterName('');
          setRegisterEmail('');
          setRegisterPassword('');
          setRegisterGender(null);
        }

        return;
      }

      const result = await onLogin({
        email: loginEmail,
        password: loginPassword,
      });

      if (!result?.ok) {
        setError(result?.error ?? 'Не удалось выполнить вход');
        if (result?.field) focusField(result.field);
      }
    } catch (submitError) {
      setError(submitError?.message ?? 'Не удалось выполнить действие');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    if (isSubmitting) return;
    clearMessages();
    setIsSubmitting(true);

    try {
      const result = await onDemoLogin();
      if (!result?.ok) setError(result?.error ?? 'Не удалось запустить демо-вход');
    } catch (demoError) {
      setError(demoError?.message ?? 'Не удалось запустить демо-вход');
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
            Добавьте вещи из своего гардероба, чтобы легко подбирать сочетания и собирать
            готовые капсулы на каждый сезон
          </p>
        </div>

        <div className="auth__card">
          {!resetMode ? (
            <Tabs value={mode} onValueChange={switchMode} className="auth__tabs">
              <TabsList aria-label="Вход или регистрация" className="auth__tabs-list">
                <TabsTrigger value="login">Вход</TabsTrigger>
                <TabsTrigger value="register">Регистрация</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : (
            <button
              type="button"
              className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#525866] transition-colors hover:text-[#162238]"
              onClick={closeResetMode}
            >
              <ArrowLeft className="size-3.5" />
              Вернуться к входу
            </button>
          )}

          <div className="auth__card-head">
            <p className="eyebrow">{cardEyebrow}</p>
            <h2 className="auth__card-title">{cardTitle}</h2>
            <p className="auth__card-subtitle">{cardSubtitle}</p>
          </div>

          <form
            className="auth__form"
            onSubmit={handleSubmit}
            noValidate
            autoComplete={isRegister ? 'off' : undefined}
          >
            {isRegister ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-register-name">Имя</Label>
                  <Input
                    id="auth-register-name"
                    ref={nameRef}
                    value={registerName}
                    autoComplete="off"
                    onChange={(event) => {
                      setRegisterName(event.target.value);
                      clearMessages();
                    }}
                    placeholder="Как к вам обращаться"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-register-email">Email</Label>
                  <Input
                    id="auth-register-email"
                    ref={emailRef}
                    type="email"
                    value={registerEmail}
                    autoComplete="off"
                    onChange={(event) => {
                      setRegisterEmail(event.target.value);
                      clearMessages();
                    }}
                    placeholder="you@example.com"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-register-password">Пароль</Label>
                  <Input
                    id="auth-register-password"
                    ref={passwordRef}
                    type="password"
                    value={registerPassword}
                    autoComplete="new-password"
                    onChange={(event) => {
                      setRegisterPassword(event.target.value);
                      clearMessages();
                    }}
                    placeholder="Не короче 6 символов"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>Пол</Label>
                  <GenderPicker
                    value={registerGender}
                    onChange={(value) => {
                      setRegisterGender(value);
                      clearMessages();
                    }}
                    ariaLabel="Пол в профиле"
                  />
                  <p className="auth__field-hint">
                    Пол сохраняется в профиле и виден в шапке.
                  </p>
                </div>
              </>
            ) : null}

            {resetMode ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="auth-reset-email">Email</Label>
                <Input
                  id="auth-reset-email"
                  ref={resetEmailRef}
                  type="email"
                  value={resetEmail}
                  autoComplete="email"
                  autoFocus
                  onChange={(event) => {
                    setResetEmail(event.target.value);
                    clearMessages();
                  }}
                  placeholder="you@example.com"
                />
              </div>
            ) : null}

            {!isRegister && !resetMode ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-login-email">Email</Label>
                  <Input
                    id="auth-login-email"
                    ref={emailRef}
                    type="email"
                    value={loginEmail}
                    autoComplete="email"
                    onChange={(event) => {
                      setLoginEmail(event.target.value);
                      clearMessages();
                    }}
                    placeholder="you@example.com"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="auth-login-password">Пароль</Label>
                    <button
                      type="button"
                      className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#525866] transition-colors hover:text-[#162238]"
                      onClick={openResetMode}
                    >
                      Забыли пароль?
                    </button>
                  </div>
                  <Input
                    id="auth-login-password"
                    ref={passwordRef}
                    type="password"
                    value={loginPassword}
                    autoComplete="current-password"
                    onChange={(event) => {
                      setLoginPassword(event.target.value);
                      clearMessages();
                    }}
                    placeholder="Ваш пароль"
                  />
                </div>
              </>
            ) : null}

            {notice ? (
              <p
                className="rounded-xl border border-[#162238]/15 bg-white px-3 py-2 text-sm leading-snug text-[#162238]"
                role="status"
              >
                {notice}
              </p>
            ) : null}

            {error ? (
              <p className="auth__error" role="alert">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              className="auth__submit"
              disabled={isSubmitting}
            >
              {resetMode
                ? isSubmitting
                  ? 'Отправляем…'
                  : 'Отправить ссылку'
                : isRegister
                  ? isSubmitting
                    ? 'Создаём профиль…'
                    : 'Создать профиль'
                  : isSubmitting
                    ? 'Входим…'
                    : 'Войти'}
              <ArrowRight />
            </Button>
          </form>

          {!isRegister && !resetMode ? (
            <>
              <div className="auth__divider" role="separator">
                <span>или</span>
              </div>

              <Button
                type="button"
                variant="ghost"
                className="auth__demo"
                disabled={isSubmitting}
                onClick={handleDemoLogin}
              >
                <Sparkles />
                Быстрый демо-вход
              </Button>
              <p className="auth__demo-hint">
                Анонимный профиль «Анна» с 14 вещами. Email и пароль не нужны.
              </p>
            </>
          ) : null}

          {resetMode ? (
            <p className="mt-3 flex items-start gap-2 text-xs leading-snug text-[#525866]">
              <Mail className="mt-0.5 size-3.5 shrink-0" />
              Письмо отправляет Supabase. Если оно не пришло, проверьте папку
              «Спам» и настройку SMTP в проекте Supabase.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
