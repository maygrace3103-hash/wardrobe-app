import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, Mail, Sparkles, UserPlus } from 'lucide-react';

import { GENDERS } from '../lib/auth.js';
import { cn } from '../lib/utils.js';
import { Button } from '../components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs.jsx';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group.jsx';

const OAUTH_PROVIDERS = {
  google: {
    id: 'google',
    name: 'Google',
    stepTitle: 'Вход через аккаунт Google',
    emailPlaceholder: 'you@gmail.com',
  },
  yandex: {
    id: 'yandex',
    name: 'Яндекс',
    stepTitle: 'Вход с Яндекс ID',
    emailPlaceholder: 'you@yandex.ru',
  },
};

function OauthLogo({ provider, compact = false }) {
  return (
    <span
      className={`auth__oauth-logo auth__oauth-logo--${provider}${compact ? ' auth__oauth-logo--sm' : ''}`}
      aria-hidden="true"
    >
      {provider === 'google' ? (
        <svg viewBox="0 0 48 48" className="auth__google-mark">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </svg>
      ) : (
        <span className="auth__yandex-mark">Я</span>
      )}
    </span>
  );
}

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
export function AuthScreen({
  onLogin,
  onRegister,
  onRequestCode,
  onCodeLogin,
  onProviderLogin,
  onDemoLogin,
  providerProfiles = [],
}) {
  const [mode, setMode] = useState('login');
  const [loginMethod, setLoginMethod] = useState('password');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerGender, setRegisterGender] = useState(null);
  const [error, setError] = useState('');

  // Код письма живёт только в состоянии экрана: ни письмо, ни код
  // не сохраняются в localStorage и исчезают после перезагрузки.
  const [pendingCode, setPendingCode] = useState(null);
  const [codeValue, setCodeValue] = useState('');
  const [codeName, setCodeName] = useState('');
  const [codeGender, setCodeGender] = useState(null);

  const [oauthProvider, setOauthProvider] = useState(null);
  const [oauthStep, setOauthStep] = useState('accounts');
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthName, setOauthName] = useState('');
  const [oauthGender, setOauthGender] = useState(null);
  const [oauthError, setOauthError] = useState('');

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const codeRef = useRef(null);
  const codeNameRef = useRef(null);
  const oauthEmailRef = useRef(null);
  const oauthNameRef = useRef(null);

  const isRegister = mode === 'register';
  const isCodeLogin = !isRegister && loginMethod === 'code';
  const codeIsSent = Boolean(pendingCode);
  const oauthInfo = oauthProvider ? OAUTH_PROVIDERS[oauthProvider] : null;
  const oauthProfiles = oauthProvider
    ? providerProfiles.filter((profile) => profile.provider === oauthProvider)
    : [];

  let cardEyebrow = 'С возвращением';
  let cardTitle = 'Войдите в гардероб';
  let cardSubtitle = 'Продолжите работу со своим гардеробом и капсулами.';

  if (isRegister) {
    cardEyebrow = 'Новый профиль';
    cardTitle = 'Создайте профиль';
    cardSubtitle =
      'Имя, email и пол нужны для личного гардероба и профиля в приложении.';
  } else if (isCodeLogin) {
    cardEyebrow = codeIsSent ? 'Проверьте почту' : 'Вход без пароля';
    cardTitle = codeIsSent ? 'Введите код' : 'Войдите по коду';
    cardSubtitle = codeIsSent
      ? `Код «отправлен» на ${pendingCode.email}.`
      : 'Пришлём 4-значный код на email — это имитация, письмо не покидает приложение.';
  }

  function resetCodeStage() {
    setPendingCode(null);
    setCodeValue('');
    setCodeName('');
    setCodeGender(null);
  }

  function focusField(field) {
    if (field === 'name') {
      (codeIsSent ? codeNameRef : nameRef).current?.focus();
    }
    if (field === 'email') emailRef.current?.focus();
    if (field === 'password') passwordRef.current?.focus();
    if (field === 'code') codeRef.current?.focus();
    if (field === 'oauth-name') oauthNameRef.current?.focus();
  }

  function switchMode(nextMode) {
    if (nextMode === mode) return;

    if (nextMode === 'register') {
      setRegisterName('');
      setRegisterEmail('');
      setRegisterPassword('');
      setRegisterGender(null);
    }

    setMode(nextMode);
    setError('');
    resetCodeStage();
  }

  function handleLoginMethodChange(nextMethod) {
    if (!nextMethod || nextMethod === loginMethod) return;
    setLoginMethod(nextMethod);
    setError('');
    resetCodeStage();
  }

  function applyCodeResult(result, { resetProfile = true } = {}) {
    if (!result?.ok) {
      setError(result?.error ?? 'Не удалось отправить код');
      if (result?.field) focusField(result.field);
      return false;
    }

    setError('');
    setPendingCode({
      email: result.email,
      code: result.code,
      isNewUser: result.isNewUser,
    });
    setCodeValue('');
    if (resetProfile) {
      setCodeName(result.suggestedName ?? '');
      setCodeGender(null);
    }
    return true;
  }

  function handleSendCode(targetEmail) {
    applyCodeResult(onRequestCode({ email: targetEmail }));
  }

  function handleResendCode() {
    if (!pendingCode) return;
    applyCodeResult(onRequestCode({ email: pendingCode.email }), { resetProfile: false });
  }

  function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (isRegister) {
      const result = onRegister({
        name: registerName,
        email: registerEmail,
        password: registerPassword,
        gender: registerGender,
      });
      if (result?.ok) return;
      setError(result?.error ?? 'Не удалось создать профиль');
      if (result?.field) focusField(result.field);
      return;
    }

    if (isCodeLogin) {
      if (!pendingCode) {
        handleSendCode(loginEmail);
        return;
      }

      const result = onCodeLogin({
        email: pendingCode.email,
        expectedEmail: pendingCode.email,
        code: codeValue,
        expectedCode: pendingCode.code,
        name: codeName,
        gender: codeGender,
      });

      if (result?.ok) return;
      setError(result?.error ?? 'Не удалось войти по коду');
      if (result?.field) focusField(result.field);
      return;
    }

    const result = onLogin({ email: loginEmail, password: loginPassword });
    if (result?.ok) return;
    setError(result?.error ?? 'Не удалось выполнить действие');
    if (result?.field) focusField(result.field);
  }

  function handleDemoLogin() {
    setError('');
    onDemoLogin();
  }

  function openOauth(provider) {
    const hasAccounts = providerProfiles.some((profile) => profile.provider === provider);
    setOauthProvider(provider);
    setOauthStep(hasAccounts ? 'accounts' : 'email');
    setOauthEmail('');
    setOauthName('');
    setOauthGender(null);
    setOauthError('');
  }

  function closeOauth() {
    setOauthProvider(null);
    setOauthStep('accounts');
    setOauthEmail('');
    setOauthName('');
    setOauthGender(null);
    setOauthError('');
  }

  function startAnotherOauthAccount() {
    setOauthStep('email');
    setOauthEmail('');
    setOauthName('');
    setOauthGender(null);
    setOauthError('');
  }

  function backToOauthAccounts() {
    setOauthStep('accounts');
    setOauthError('');
  }

  function backToOauthEmail() {
    setOauthStep('email');
    setOauthError('');
  }

  function handleOauthProfile(profile) {
    const result = onProviderLogin({
      provider: profile.provider,
      userId: profile.id,
    });

    if (!result?.ok) {
      setOauthError(result?.error ?? 'Не удалось войти через профиль');
      return;
    }

    closeOauth();
  }

  function handleOauthEmailSubmit(event) {
    event.preventDefault();
    setOauthError('');

    const result = onProviderLogin({
      provider: oauthProvider,
      email: oauthEmail,
    });

    if (result?.ok) {
      closeOauth();
      return;
    }

    if (result?.needsProfile) {
      setOauthStep('profile');
      setOauthName('');
      setOauthGender(null);
      return;
    }

    setOauthError(result?.error ?? 'Не удалось продолжить');
    if (result?.field === 'email') oauthEmailRef.current?.focus();
  }

  function handleOauthCreate(event) {
    event.preventDefault();
    setOauthError('');

    const result = onProviderLogin({
      provider: oauthProvider,
      email: oauthEmail,
      name: oauthName,
      gender: oauthGender,
    });

    if (result?.ok) {
      closeOauth();
      return;
    }

    setOauthError(result?.error ?? 'Не удалось создать профиль');
    if (result?.field === 'email') {
      setOauthStep('email');
      return;
    }
    if (result?.field === 'name') oauthNameRef.current?.focus();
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
          <Tabs value={mode} onValueChange={switchMode} className="auth__tabs">
            <TabsList aria-label="Вход или регистрация" className="auth__tabs-list">
              <TabsTrigger value="login">Вход</TabsTrigger>
              <TabsTrigger value="register">Регистрация</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="auth__card-head">
            <p className="eyebrow">{cardEyebrow}</p>
            <h2 className="auth__card-title">{cardTitle}</h2>
            <p className="auth__card-subtitle">{cardSubtitle}</p>
          </div>

          {!isRegister ? (
            <div className="auth__method">
              <span className="auth__field-hint">Способ входа</span>
              <ToggleGroup
                type="single"
                value={loginMethod}
                onValueChange={handleLoginMethodChange}
                className="auth__methods"
                aria-label="Способ входа"
              >
                <ToggleGroupItem value="password" className="auth__method-item">
                  <KeyRound />
                  Пароль
                </ToggleGroupItem>
                <ToggleGroupItem value="code" className="auth__method-item">
                  <Mail />
                  По коду из письма
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          ) : null}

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
                      if (error) setError('');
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
                      if (error) setError('');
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
                      if (error) setError('');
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
                      if (error) setError('');
                    }}
                    ariaLabel="Пол в профиле"
                  />
                  <p className="auth__field-hint">
                    Пол сохраняется в профиле и виден в шапке.
                  </p>
                </div>
              </>
            ) : null}

            {!isRegister && !codeIsSent ? (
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
                    if (error) setError('');
                  }}
                  placeholder="you@example.com"
                />
              </div>
            ) : null}

            {!isRegister && !isCodeLogin ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="auth-login-password">Пароль</Label>
                <Input
                  id="auth-login-password"
                  ref={passwordRef}
                  type="password"
                  value={loginPassword}
                  autoComplete="current-password"
                  onChange={(event) => {
                    setLoginPassword(event.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ваш пароль"
                />
              </div>
            ) : null}

            {isCodeLogin && codeIsSent ? (
              <>
                <div className="auth__code" aria-live="polite">
                  <span className="auth__code-label">Код из письма</span>
                  <strong className="auth__code-value">{pendingCode.code}</strong>
                  <span className="auth__code-note">
                    Имитация письма: код показан здесь только для проверки.
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-code">Введите код</Label>
                  <Input
                    id="auth-code"
                    ref={codeRef}
                    value={codeValue}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={4}
                    onChange={(event) => {
                      setCodeValue(event.target.value.replace(/\D/g, '').slice(0, 4));
                      if (error) setError('');
                    }}
                    placeholder="0000"
                    className="auth__code-input"
                  />
                </div>

                {pendingCode.isNewUser ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="auth-code-name">Имя для нового профиля</Label>
                      <Input
                        id="auth-code-name"
                        ref={codeNameRef}
                        value={codeName}
                        autoComplete="name"
                        onChange={(event) => {
                          setCodeName(event.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Как к вам обращаться"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label>Пол</Label>
                      <GenderPicker
                        value={codeGender}
                        onChange={(value) => {
                          setCodeGender(value);
                          if (error) setError('');
                        }}
                        ariaLabel="Пол для нового профиля"
                      />
                    </div>
                  </>
                ) : null}

                <div className="auth__code-actions">
                  <Button type="button" variant="ghost" size="sm" onClick={handleResendCode}>
                    Отправить новый код
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      resetCodeStage();
                      setError('');
                    }}
                  >
                    Изменить email
                  </Button>
                </div>
              </>
            ) : null}

            {error ? (
              <p className="auth__error" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="auth__submit">
              {isRegister
                ? 'Создать профиль'
                : isCodeLogin
                  ? codeIsSent
                    ? pendingCode.isNewUser
                      ? 'Создать профиль и войти'
                      : 'Войти по коду'
                    : 'Отправить код'
                  : 'Войти'}
              <ArrowRight />
            </Button>
          </form>

          <div className="auth__divider" role="separator">
            <span>или</span>
          </div>

          <div className="auth__providers">
            <Button
              type="button"
              variant="outline"
              className="auth__provider"
              onClick={() => openOauth('google')}
            >
              <span className="auth__provider-mark" aria-hidden="true">
                G
              </span>
              Продолжить с Google
            </Button>
            <Button
              type="button"
              variant="outline"
              className="auth__provider"
              onClick={() => openOauth('yandex')}
            >
              <span
                className="auth__provider-mark auth__provider-mark--yandex"
                aria-hidden="true"
              >
                Я
              </span>
              Продолжить с Яндекс
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            className="auth__demo"
            onClick={handleDemoLogin}
          >
            <Sparkles />
            Быстрый демо-вход
          </Button>
          <p className="auth__demo-hint">
            Готовый профиль с 14 вещами. Email и пароль не нужны.
          </p>
        </div>
      </div>

      <Dialog
        open={Boolean(oauthProvider)}
        onOpenChange={(open) => {
          if (!open) closeOauth();
        }}
      >
        <DialogContent className="sm:max-w-sm">
          {oauthStep === 'accounts' ? (
            <div className="auth__oauth-head">
              <OauthLogo provider={oauthProvider} />
              <DialogHeader className="auth__oauth-header">
                <DialogTitle className="auth__oauth-title">Выберите аккаунт</DialogTitle>
                <DialogDescription className="auth__oauth-subtitle">
                  для перехода в приложение «Цифровой гардероб»
                </DialogDescription>
              </DialogHeader>
            </div>
          ) : (
            <div className="auth__oauth-step">
              <button
                type="button"
                className="auth__oauth-back"
                onClick={oauthStep === 'profile' ? backToOauthEmail : backToOauthAccounts}
              >
                <ArrowLeft className="size-3.5" />
                {oauthStep === 'profile' ? 'Назад' : 'Назад к выбору аккаунта'}
              </button>

              <div className="auth__oauth-service">
                <OauthLogo provider={oauthProvider} compact />
                <DialogHeader className="auth__oauth-step-header">
                  <DialogTitle className="auth__oauth-step-title">
                    {oauthStep === 'profile' ? 'Новый аккаунт' : oauthInfo?.stepTitle}
                  </DialogTitle>
                  <DialogDescription className="auth__oauth-step-subtitle">
                    {oauthStep === 'profile'
                      ? `Аккаунт ${oauthEmail} ещё не сохранён. Заполните имя и пол.`
                      : 'Введите email, чтобы продолжить.'}
                  </DialogDescription>
                </DialogHeader>
              </div>
            </div>
          )}

          {oauthStep === 'accounts' ? (
            <>
              {oauthProfiles.length > 0 ? (
                <div className="auth__oauth-profiles">
                  {oauthProfiles.map((profile) => (
                    <button
                      key={profile.id}
                      type="button"
                      className="auth__oauth-profile"
                      onClick={() => handleOauthProfile(profile)}
                    >
                      <span className="auth__oauth-avatar" aria-hidden="true">
                        {profile.name.trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <span className="auth__oauth-profile-body min-w-0 flex-1 text-left">
                        <span className="auth__oauth-name truncate">{profile.name}</span>
                        <span className="auth__oauth-meta truncate">{profile.email}</span>
                      </span>
                      <ArrowRight className="size-3.5 shrink-0" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="auth__oauth-empty">Сохранённых аккаунтов пока нет.</p>
              )}

              <button
                type="button"
                className="auth__oauth-another"
                onClick={startAnotherOauthAccount}
              >
                <UserPlus className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">Использовать другой аккаунт</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </button>
            </>
          ) : oauthStep === 'email' ? (
            <form
              className="auth__form auth__form--oauth"
              onSubmit={handleOauthEmailSubmit}
              noValidate
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="oauth-email">Email</Label>
                <Input
                  id="oauth-email"
                  ref={oauthEmailRef}
                  type="email"
                  value={oauthEmail}
                  autoComplete="email"
                  autoFocus
                  onChange={(event) => {
                    setOauthEmail(event.target.value);
                    if (oauthError) setOauthError('');
                  }}
                  placeholder={oauthInfo?.emailPlaceholder}
                />
              </div>

              {oauthError ? (
                <p className="auth__error" role="alert">
                  {oauthError}
                </p>
              ) : null}

              <Button type="submit" className="auth__submit">
                Продолжить
                <ArrowRight />
              </Button>
            </form>
          ) : (
            <form
              className="auth__form auth__form--oauth"
              onSubmit={handleOauthCreate}
              noValidate
            >
              <div className="auth__oauth-email-chip">
                <span className="auth__field-hint">Аккаунт</span>
                <span className="auth__oauth-email-value truncate">{oauthEmail}</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="oauth-name">Имя</Label>
                <Input
                  id="oauth-name"
                  ref={oauthNameRef}
                  value={oauthName}
                  autoComplete="name"
                  autoFocus
                  onChange={(event) => {
                    setOauthName(event.target.value);
                    if (oauthError) setOauthError('');
                  }}
                  placeholder="Как к вам обращаться"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Пол</Label>
                <GenderPicker
                  value={oauthGender}
                  onChange={(value) => {
                    setOauthGender(value);
                    if (oauthError) setOauthError('');
                  }}
                  ariaLabel="Пол в профиле"
                />
              </div>

              {oauthError ? (
                <p className="auth__error" role="alert">
                  {oauthError}
                </p>
              ) : null}

              <Button type="submit" className="auth__submit">
                Создать аккаунт и войти
                <ArrowRight />
              </Button>
            </form>
          )}

          <p className="auth__oauth-note">
            Локальный прототип авторизации · данные сохраняются в браузере
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
