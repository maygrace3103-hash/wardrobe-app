import { useEffect, useState } from 'react';
import { useWardrobe } from './hooks/useWardrobe.js';
import { WardrobeScreen } from './screens/WardrobeScreen.jsx';
import { CapsuleScreen } from './screens/CapsuleScreen.jsx';
import { LookbookBoardScreen } from './screens/LookbookBoardScreen.jsx';
import { OutfitPanel } from './components/OutfitPanel.jsx';
import { AddItemModal } from './components/AddItemModal.jsx';
import { ProfileModal } from './components/ProfileModal.jsx';
import { AuthScreen } from './components/AuthScreen.jsx';
import { PasswordRecoveryScreen } from './components/PasswordRecoveryScreen.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { Button } from './components/ui/button.jsx';
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs.jsx';
import { getGenderLabel } from './lib/auth.js';
import { cn } from './lib/utils.js';
import { getItemImage } from './data/meta.js';
import {
  LOOKBOOK_SLOT_IDS,
  addItemToLookbook,
  applyItemsToLookbook,
  createEmptyLookbookLook,
  getLookbookSlot,
  isItemInLookbook,
  removeItemFromLookbook,
} from './lib/lookbook.js';

// Русские формы множественного числа: 1 вещь, 2–4 вещи, 5+ вещей.
// Отдельно обрабатываем 11–14, где форма всегда «вещей»/«капсул».
function pluralizeRu(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function AppLoading({ title, text }) {
  return (
    <div className="auth">
      <div className="auth__inner">
        <div className="auth__card">
          <div className="auth__card-head">
            <p className="eyebrow">Supabase</p>
            <h2 className="auth__card-title">{title}</h2>
            <p className="auth__card-subtitle">{text}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AppLoadError({ message, onRetry, onLogout }) {
  return (
    <div className="auth">
      <div className="auth__inner">
        <div className="auth__card">
          <div className="auth__card-head">
            <p className="eyebrow">Ошибка загрузки</p>
            <h2 className="auth__card-title">Не удалось открыть гардероб</h2>
            <p className="auth__card-subtitle">{message}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onRetry}>
              Повторить
            </Button>
            <Button type="button" variant="outline" onClick={onLogout}>
              Выйти
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const {
    authUser,
    currentUser,
    items,
    capsules,
    activeCapsule,
    capsuleItems,
    isAuthLoading,
    isDataLoading,
    loadError,
    passwordRecovery,
    notice,
    register,
    login,
    resetPassword,
    updatePassword,
    cancelPasswordRecovery,
    demoLogin,
    logout,
    updateProfile,
    addItem,
    updateItem,
    removeItem,
    toggleItemInCapsule,
    setCapsuleItems,
    setActiveCapsule,
    createCapsule,
    deleteCapsule,
    resetToDemo,
    reload,
  } = useWardrobe();

  const [screen, setScreen] = useState('wardrobe');
  const [selectedId, setSelectedId] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [lookbookLook, setLookbookLook] = useState(createEmptyLookbookLook);
  const [lookbookPositions, setLookbookPositions] = useState({});
  const [highlightId, setHighlightId] = useState(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [createCapsuleRequested, setCreateCapsuleRequested] = useState(false);

  const selectedItem = items.find((item) => item.id === selectedId) ?? null;
  const editingItem =
    items.find((item) => item.id === editingItemId) ?? null;
  const itemsCountLabel = `${items.length} ${pluralizeRu(
    items.length,
    'вещь',
    'вещи',
    'вещей',
  )}`;
  const capsulesCountLabel = `${capsules.length} ${pluralizeRu(
    capsules.length,
    'капсула',
    'капсулы',
    'капсул',
  )}`;

  useEffect(() => {
    if (!highlightId) return undefined;
    const timer = setTimeout(() => setHighlightId(null), 2600);
    return () => clearTimeout(timer);
  }, [highlightId]);

  useEffect(() => {
    if (!confirmingReset) return undefined;
    const timer = setTimeout(() => setConfirmingReset(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmingReset]);

  // Смена пользователя (вход, демо-вход, выход) возвращает интерфейс
  // в исходное состояние: без выбранной вещи, модалок и фильтров-артефактов.
  useEffect(() => {
    setScreen('wardrobe');
    setSelectedId(null);
    setIsAddOpen(false);
    setEditingItemId(null);
    setIsProfileOpen(false);
    setLookbookLook(createEmptyLookbookLook());
    setLookbookPositions({});
    setHighlightId(null);
    setConfirmingReset(false);
    setCreateCapsuleRequested(false);
  }, [currentUser?.id]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key !== 'Escape') return;
      if (isAddOpen) {
        setIsAddOpen(false);
        setEditingItemId(null);
      } else if (isProfileOpen) setIsProfileOpen(false);
      else setSelectedId(null);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddOpen, isProfileOpen]);

  async function handleItemSubmit(form) {
    if (editingItem) {
      const result = await updateItem(editingItem.id, form);
      if (!result?.ok) return result;

      const updated = result.item;
      setIsAddOpen(false);
      setEditingItemId(null);
      setHighlightId(updated.id);
      // Из конструктора после быстрого добавления фото возвращаемся на доску,
      // из остальных экранов — в гардероб.
      setScreen(screen === 'lookbook' ? 'lookbook' : 'wardrobe');
      // Если вещь была на доске, переносим её в актуальный слот:
      // категория могла измениться при редактировании.
      setLookbookLook((current) => {
        if (!isItemInLookbook(current, updated.id)) return current;

        let next = current;
        LOOKBOOK_SLOT_IDS.forEach((slotId) => {
          next = removeItemFromLookbook(next, slotId, updated.id);
        });

        const nextSlot = getLookbookSlot(updated.category);
        if (nextSlot) next = addItemToLookbook(next, updated);
        return next;
      });
      return result;
    }

    const result = await addItem(form);
    if (!result?.ok) return result;

    const created = result.item;
    setIsAddOpen(false);
    setScreen('wardrobe');
    setHighlightId(created.id);
    // Требование сценария: панель «С чем носить» открывается сразу для новой вещи.
    setSelectedId(created.id);
    return result;
  }

  function handleOpenAddItem() {
    setEditingItemId(null);
    setIsAddOpen(true);
  }

  function handleOpenEditItem(item) {
    setEditingItemId(item.id);
    setIsAddOpen(true);
  }

  // Подтверждение встроено в кнопку на карточке (два клика),
  // поэтому window.confirm здесь не используется.
  async function handleRemoveItem(item) {
    const result = await removeItem(item.id);
    if (!result?.ok) return;

    if (selectedId === item.id) setSelectedId(null);
    if (highlightId === item.id) setHighlightId(null);
    setLookbookLook((current) => {
      if (!isItemInLookbook(current, item.id)) return current;

      let next = current;
      LOOKBOOK_SLOT_IDS.forEach((slotId) => {
        next = removeItemFromLookbook(next, slotId, item.id);
      });
      return next;
    });
  }

  // «На доску» на карточке вещи: ставим её в нужный слот и открываем конструктор.
  // Без фото вещь на холст не попадает — вместо этого открываем форму загрузки.
  function handleAddLookbookItem(item) {
    const slotId = getLookbookSlot(item.category);
    if (!slotId) return;

    if (!getItemImage(item)) {
      setScreen('lookbook');
      setEditingItemId(item.id);
      setIsAddOpen(true);
      setSelectedId(null);
      return;
    }

    setLookbookLook((current) => addItemToLookbook(current, item));
    setScreen('lookbook');
    setSelectedId(null);
  }

  // «На доску» на карточке готового образа: образ заменяет содержимое холста,
  // но только вещами с фото.
  function handleAddLookbookOutfit(outfit) {
    if (!outfit) return;

    const wornItems = [
      outfit.slots?.foundation,
      outfit.slots?.mid,
      outfit.slots?.outer,
      outfit.slots?.bottom,
      outfit.slots?.shoes,
      outfit.slots?.accessory,
    ]
      .filter(Boolean)
      .filter((item) => Boolean(getItemImage(item)));

    setLookbookLook(applyItemsToLookbook(createEmptyLookbookLook(), wornItems));
    setLookbookPositions({});
    setScreen('lookbook');
    setSelectedId(null);
  }

  // Клик по вещи внутри конструктора: добавляет её в группу, не меняя экран.
  function handlePlaceLookbookItem(item) {
    const slotId = getLookbookSlot(item.category);
    if (!slotId) return;

    setLookbookLook((current) => addItemToLookbook(current, item));
  }

  function handleRemoveLookbookItem(slotId, itemId) {
    setLookbookLook((current) => removeItemFromLookbook(current, slotId, itemId));
  }

  function handleApplyLookbook(nextLook) {
    setLookbookLook(nextLook);
  }

  function handleClearLookbook() {
    setLookbookLook(createEmptyLookbookLook());
    setLookbookPositions({});
  }

  function handleSaveProfile(form) {
    return updateProfile(form);
  }

  function handleRequestCreateCapsule() {
    setScreen('capsule');
    setCreateCapsuleRequested(true);
  }

  async function handleResetClick() {
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }

    const result = await resetToDemo();
    if (result?.ok) {
      setSelectedId(null);
      setHighlightId(null);
      setLookbookLook(createEmptyLookbookLook());
      setLookbookPositions({});
      setScreen('wardrobe');
    }
    setConfirmingReset(false);
  }

  async function handleLogout() {
    await logout();
    setSelectedId(null);
    setIsAddOpen(false);
    setEditingItemId(null);
    setIsProfileOpen(false);
    setLookbookLook(createEmptyLookbookLook());
    setLookbookPositions({});
    setHighlightId(null);
    setScreen('wardrobe');
    setConfirmingReset(false);
    setCreateCapsuleRequested(false);
  }

  if (isAuthLoading) {
    return (
      <AppLoading
        title="Подключаемся к Supabase"
        text="Проверяем сохранённую сессию…"
      />
    );
  }

  if (passwordRecovery) {
    return (
      <PasswordRecoveryScreen
        onSubmit={updatePassword}
        onCancel={cancelPasswordRecovery}
      />
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        onLogin={login}
        onRegister={register}
        onResetPassword={resetPassword}
        onDemoLogin={demoLogin}
      />
    );
  }

  if (!currentUser && isDataLoading) {
    return (
      <AppLoading
        title="Загружаем гардероб"
        text="Получаем профиль, вещи и капсулы из Supabase…"
      />
    );
  }

  if (!currentUser && loadError) {
    return (
      <AppLoadError
        message={loadError}
        onRetry={reload}
        onLogout={handleLogout}
      />
    );
  }

  if (!currentUser) {
    return (
      <AppLoading
        title="Открываем профиль"
        text="Это займёт пару секунд…"
      />
    );
  }

  const userInitial = currentUser.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <div className="app">
      {notice ? (
        <div
          className={cn(
            'fixed right-6 top-20 z-[60] max-w-sm rounded-2xl border px-4 py-3 text-sm leading-snug shadow-lg',
            notice.type === 'error'
              ? 'border-[#B91C1C] bg-white text-[#B91C1C]'
              : 'border-[#162238] bg-[#162238] text-white',
          )}
          role={notice.type === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </div>
      ) : null}

      <header className="topbar">
        <div className="topbar__inner">
          <nav className="topbar__nav" aria-label="Разделы">
            <Tabs
              value={screen}
              onValueChange={(value) => {
                if (value !== 'wardrobe') setSelectedId(null);
                setScreen(value);
              }}
            >
              <TabsList aria-label="Экраны">
                <TabsTrigger value="wardrobe">Гардероб</TabsTrigger>
                <TabsTrigger value="capsule">Капсула</TabsTrigger>
                <TabsTrigger value="lookbook">Конструктор</TabsTrigger>
              </TabsList>
            </Tabs>
          </nav>

          <div className="topbar__user">
            <button
              type="button"
              className="topbar__user-badge"
              title={`${currentUser.name} · ${getGenderLabel(currentUser.gender)} — открыть личный кабинет`}
              aria-label="Открыть личный кабинет"
              onClick={() => setIsProfileOpen(true)}
            >
              <span className="topbar__user-avatar" aria-hidden="true">
                {userInitial}
              </span>
              <span className="topbar__user-info">
                <span className="topbar__user-name">{currentUser.name}</span>
                <span className="topbar__user-gender">
                  {getGenderLabel(currentUser.gender)}
                </span>
              </span>
            </button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="topbar__logout"
              onClick={handleLogout}
            >
              Выйти
            </Button>
          </div>
        </div>
      </header>

      <main className={`app-body${selectedItem ? ' has-panel' : ''}`}>
        <div className="app-main">
          <ErrorBoundary
            key={screen}
            label={
              screen === 'wardrobe'
                ? 'Гардероб'
                : screen === 'capsule'
                  ? 'Капсула'
                  : 'Конструктор'
            }
          >
            {screen === 'wardrobe' ? (
              <WardrobeScreen
                items={items}
                capsules={capsules}
                itemsCountLabel={itemsCountLabel}
                capsulesCountLabel={capsulesCountLabel}
                selectedId={selectedId}
                highlightId={highlightId}
                onOpenItem={setSelectedId}
                onToggleItemCapsule={toggleItemInCapsule}
                onAddItem={handleOpenAddItem}
                onRemoveItem={handleRemoveItem}
                onEditItem={handleOpenEditItem}
                onAddToBoard={handleAddLookbookItem}
                onRequestCreateCapsule={handleRequestCreateCapsule}
              />
            ) : screen === 'capsule' ? (
              <CapsuleScreen
                items={items}
                capsules={capsules}
                activeCapsule={activeCapsule}
                capsuleItems={capsuleItems}
                onSelectCapsule={setActiveCapsule}
                onCreateCapsule={createCapsule}
                onDeleteCapsule={deleteCapsule}
                onOpenItem={setSelectedId}
                onToggleItemInCapsule={toggleItemInCapsule}
                onApplyItems={setCapsuleItems}
                onAddToBoard={handleAddLookbookOutfit}
                createRequested={createCapsuleRequested}
                onCreateRequestHandled={() => setCreateCapsuleRequested(false)}
              />
            ) : (
              <LookbookBoardScreen
                items={items}
                capsules={capsules}
                activeCapsule={activeCapsule}
                look={lookbookLook}
                positions={lookbookPositions}
                onPlaceItem={handlePlaceLookbookItem}
                onRemoveItem={handleRemoveLookbookItem}
                onApplyLook={handleApplyLookbook}
                onClear={handleClearLookbook}
                onPositionsChange={setLookbookPositions}
                onRequestPhoto={handleOpenEditItem}
              />
            )}
          </ErrorBoundary>
        </div>

        {selectedItem ? (
          <OutfitPanel
            item={selectedItem}
            allItems={items}
            onSelectItem={setSelectedId}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </main>

      <footer className="app-footer">
        <div className="app-footer__inner">
          <Button
            type="button"
            variant={confirmingReset ? 'destructive' : 'ghost'}
            size="sm"
            className="app-footer__reset"
            onClick={handleResetClick}
          >
            {confirmingReset ? 'Сбросить?' : 'Сбросить к демо'}
          </Button>
        </div>
      </footer>

      {isAddOpen ? (
        <AddItemModal
          key={editingItem ? editingItem.id : 'new-item'}
          item={editingItem}
          onClose={() => {
            setIsAddOpen(false);
            setEditingItemId(null);
          }}
          onSubmit={handleItemSubmit}
        />
      ) : null}

      {isProfileOpen ? (
        <ProfileModal
          user={currentUser}
          items={items}
          capsules={capsules}
          onSave={handleSaveProfile}
          onClose={() => setIsProfileOpen(false)}
        />
      ) : null}
    </div>
  );
}
