import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import MapView from '../../components/Map/MapView';
import useZoneSocket from '../../hooks/useZoneSocket';
import TopBar from '../../components/TopBar/TopBar';
import { ACTIVITIES } from '../../components/TopBar/activities';
import BottomSheet from '../../components/BottomSheet/BottomSheet';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import Onboarding from '../../components/Onboarding/Onboarding';
import MapFilters from '../../components/MapFilters/MapFilters';
import { activeFilterCount, loadFilters, saveFilters } from '../../lib/mapFilters';
import { shareLink } from '../../lib/share';
import { shouldShowOnboarding } from '../../lib/onboarding';
import { t } from '../../i18n';
import styles from './Home.module.css';

import useGeoTracking from './hooks/useGeoTracking';
import useZonePanel from './hooks/useZonePanel';
import useOngoingActivity from './hooks/useOngoingActivity';
import useFriendsFilter from './hooks/useFriendsFilter';
import useBottomSheetDrag from './hooks/useBottomSheetDrag';
import HomeSheetContent from './HomeSheetContent';

// Що показати в тості після створення — для кожної активності своє
const CREATED_TOAST = {
  gathering: 'Збір створено — запрошення надіслано',
  cross: 'Крос створено — на старт!',
  zone: 'Ігрову зону додано на карту',
  quest: 'Квест почався — рахуємо кілометри',
};

export default function Home() {
  const { user, updateUser, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mapRef = useRef(null);

  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [toast, setToast] = useState(null);
  const [hideNonParticipants, setHideNonParticipants] = useState(false);
  const [activeActivityId, setActiveActivityId] = useState(null);
  const [sheetState, setSheetState] = useState('collapsed');
  // діалог підтвердження: { title, text, confirmLabel, loadingLabel, action }
  const [confirm, setConfirm] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(shouldShowOnboarding);
  // фільтри карти (зберігаються на пристрої) і обрана відкрита активність
  const [filters, setFiltersState] = useState(loadFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedOpen, setSelectedOpen] = useState(null);
  const [openPreset, setOpenPreset] = useState(false);
  const setFilters = useCallback((next) => {
    setFiltersState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      saveFilters(value);
      return value;
    });
  }, []);

  const toastTimer = useRef(null);
  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const {
    position,
    error,
    loading,
    nearbyUsers,
    activeZones,
    setActiveZones,
    hiddenZoneIds,
    setHiddenZoneIds,
    refreshNearby,
    openActivities,
  } = useGeoTracking(isAuthenticated);

  const { deletedZoneIds } = useZoneSocket();

  const activeActivity = useMemo(
    () => ACTIVITIES.find((a) => a.id === activeActivityId) || null,
    [activeActivityId]
  );

  const {
    ongoingActivity,
    setOngoingActivity,
    ongoingElapsed,
    isCreator,
    leaving,
    ongoingDistanceLabel,
    ongoingParticipantsCount,
    gatheringMapData,
    checkpointsMapData,
    handleLeaveActivity,
    handleDeleteActivity,
    incomingMessages,
  } = useOngoingActivity({
    user,
    position,
    setSheetState,
    setHideNonParticipants,
    onNotice: showToast,
    // фініш — одразу на екран результатів (kudos, «додати в друзі»)
    onEnded: (activity, reason) => {
      if (reason === 'completed') navigate(`/results/${activity.id}`);
    },
  });

  const {
    friendsOnly,
    nearbyUsersFiltered,
    nearbyCount,
    filterLabel,
  } = useFriendsFilter({ nearbyUsers, ongoingActivity, hideNonParticipants, filters });

  // відкриті активності — лише ті типи, що увімкнені у фільтрах; свою поточну не дублюємо
  const visibleOpen = useMemo(
    () => (openActivities || []).filter((a) => filters[a.category] !== false && a.id !== ongoingActivity?.id),
    [openActivities, filters, ongoingActivity?.id],
  );

  const {
    selectedZone,
    setSelectedZone,
    visibleZones,
    isZoneCreator,
    zoneParticipantsCount,
    deleting: deletingZone,
    handleZoneClick,
    handleHideZone,
    handleDeleteZone,
  } = useZonePanel({
    activeZones,
    setActiveZones,
    hiddenZoneIds,
    setHiddenZoneIds,
    deletedZoneIds,
    user,
    setSheetState,
  });

  const handleCancelCreate = () => setActiveActivityId(null);

  const {
    isDragging,
    isClosing,
    sheetRef,
    handlePointerDown,
    handlePointerMove,
    finishDrag,
    handleHeaderClick,
    handleHeaderMenuToggle,
    handleSidebarMenuToggle,
  } = useBottomSheetDrag({
    sheetState,
    setSheetState,
    activeActivity,
    onCloseActiveForm: handleCancelCreate,
  });

  // Прийшли зі сповіщень після «Прийняти» — одразу розгортаємо активність
  useEffect(() => {
    if (location.state?.openActivity && ongoingActivity?.id === location.state.openActivity) {
      setSheetState('expanded');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, ongoingActivity?.id, navigate]);

  const canCreateActivity = !ongoingActivity;

  // запрошення посиланням: після входу/реєстрації повертаємо на /join/<код>
  useEffect(() => {
    let code = null;
    try {
      code = sessionStorage.getItem('scalaris:join');
      sessionStorage.removeItem('scalaris:join');
    } catch {
      // без сховища
    }
    if (code) navigate(`/join/${code}`, { replace: true });
  }, [navigate]);

  const handleOpenClick = (activity) => {
    setSelectedZone(null);
    setActiveActivityId(null);
    setSelectedOpen(activity);
    setSheetState('expanded');
  };

  const handleJoined = (activity) => {
    setSelectedOpen(null);
    setOngoingActivity(activity);
    setSheetState('expanded');
    showToast(t('Ти приєднався(лась)!'));
    refreshNearby();
  };

  const handleRequested = (activity) => {
    setSelectedOpen({ ...activity, my_status: 'requested' });
    showToast(t('Заявку надіслано — автор вирішить'));
    refreshNearby();
  };

  const handleCreateOpen = () => {
    if (!canCreateActivity) return;
    setSelectedZone(null);
    setSelectedOpen(null);
    setOpenPreset(true);
    setActiveActivityId('gathering');
    setSheetState('expanded');
  };

  const handleInviteFriends = async () => {
    const result = await shareLink(window.location.origin, t('Ходімо разом — Scalaris'));
    if (result === 'copied') showToast(t('Посилання скопійовано'));
  };

  const handlePillClick = (activity) => {
    if (!canCreateActivity) return;
    setSelectedZone(null);
    setSelectedOpen(null);
    setOpenPreset(false);
    setActiveActivityId(activity.id);
    setSheetState('expanded');
  };

  const handleViewProfile = (person) => {
    navigate(`/profile/${person.id}`);
  };

  const recenterToMe = () => {
    if (position && mapRef.current) {
      try {
        mapRef.current.setView(position, mapRef.current.getZoom(), { animate: true });
      } catch {
        // карта ще не готова
      }
    }
  };

  const visibleOnMap = user?.is_visible_on_map ?? true;
  const hasActivity = !!ongoingActivity;

  const toggleVisibility = async () => {
    if (hasActivity) {
      setHideNonParticipants((prev) => !prev);
      return;
    }
    const next = !visibleOnMap;
    updateUser({ is_visible_on_map: next });
    setTogglingVisibility(true);
    try {
      await api.patch('/users/me/', { is_visible_on_map: next });
      showToast(next ? t('Тебе знову видно на карті') : t('Тебе більше не видно на карті'));
    } catch {
      updateUser({ is_visible_on_map: !next });
      showToast(t('Не вдалося змінити видимість'));
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleActivityCreated = (activity) => {
    setActiveActivityId(null);
    setSheetState('collapsed');
    showToast(t(CREATED_TOAST[activity.category] || 'Готово'));

    if (activity.category === 'zone') {
      // зона — не «поточна активність»: вона просто з'являється на карті
      refreshNearby();
      return;
    }
    setOngoingActivity(activity);
  };

  // ---------- Підтвердження небезпечних дій ----------
  const askLeave = () => setConfirm({
    title: isCreator ? t('Скасувати активність?') : t('Вийти з активності?'),
    text: isCreator
      ? t('Активність завершиться для всіх учасників.')
      : t('Інші продовжать без тебе. Повернутися можна буде лише за новим запрошенням.'),
    confirmLabel: isCreator ? t('Так, скасувати') : t('Так, вийти'),
    loadingLabel: t('Зачекай…'),
    action: handleLeaveActivity,
  });

  const askDeleteActivity = () => setConfirm({
    title: t('Видалити активність?'),
    text: t('Її буде видалено разом з історією та чатом. Цю дію не можна скасувати.'),
    confirmLabel: t('Так, видалити'),
    loadingLabel: t('Видаляємо…'),
    action: handleDeleteActivity,
  });

  const askDeleteZone = () => setConfirm({
    title: t('Видалити зону?'),
    text: t('Зона зникне з карти для всіх. Цю дію не можна скасувати.'),
    confirmLabel: t('Так, видалити'),
    loadingLabel: t('Видаляємо…'),
    action: () => handleDeleteZone(selectedZone),
  });

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirming(true);
    try {
      await confirm.action();
    } finally {
      setConfirming(false);
      setConfirm(null);
    }
  };

  return (
    <div className={styles.screen}>
      <TopBar
        user={user}
        position={position}
        togglingVisibility={togglingVisibility}
        hasActivity={hasActivity}
        hideNonParticipants={hideNonParticipants}
        visibleOnMap={visibleOnMap}
        friendsOnly={friendsOnly}
        activeActivityId={activeActivityId}
        canCreateActivity={canCreateActivity}
        onPillClick={handlePillClick}
        onHeaderMenuToggle={handleHeaderMenuToggle}
        onSidebarMenuToggle={handleSidebarMenuToggle}
        onRecenter={recenterToMe}
        onToggleVisibility={toggleVisibility}
        onToggleFriendsOnly={() => setFilters((f) => ({ ...f, people: true, friendsOnly: !f.friendsOnly }))}
        onOpenFilters={() => setShowFilters(true)}
        filtersActive={activeFilterCount(filters)}
      />

      <div className={styles.mapWrap}>
        {loading && (
          <div className={styles.overlayState}>
            <div className="lane" aria-hidden="true">
              <span className="lane__dot" />
            </div>
            <p>{t('Визначаємо твою геопозицію…')}</p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.overlayState}>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && position && (
          <MapView
            ref={mapRef}
            position={position}
            nearbyUsers={nearbyUsersFiltered}
            zones={filters.zone ? visibleZones : []}
            openActivities={visibleOpen}
            onOpenActivityClick={handleOpenClick}
            onZoneClick={(zone) => { setSelectedOpen(null); handleZoneClick(zone); }}
            gathering={gatheringMapData}
            checkpoints={checkpointsMapData}
            onViewProfile={handleViewProfile}
          />
        )}
      </div>

      <BottomSheet
        sheetRef={sheetRef}
        sheetState={sheetState}
        isDragging={isDragging}
        isClosing={isClosing}
        hasActiveActivity={!!activeActivity}
        activeActivityLabel={activeActivity ? t(activeActivity.label) : ''}
        ongoingActivity={ongoingActivity}
        ongoingElapsed={ongoingElapsed}
        ongoingDistanceLabel={ongoingDistanceLabel}
        ongoingParticipantsCount={ongoingParticipantsCount}
        selectedZone={selectedZone}
        zoneParticipantsCount={zoneParticipantsCount}
        selectedOpen={selectedOpen}
        onOpenBack={() => { setSelectedOpen(null); setSheetState('collapsed'); }}
        nearbyCount={nearbyCount}
        filterLabel={filterLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onHeaderClick={handleHeaderClick}
        onZoneBack={() => { setSelectedZone(null); setSheetState('collapsed'); }}
        onScrimClick={() => setSheetState('collapsed')}
      >
        <HomeSheetContent
          activeActivity={activeActivity}
          position={position}
          nearbyUsers={nearbyUsers}
          onCancelCreate={handleCancelCreate}
          onActivityCreated={handleActivityCreated}
          ongoingActivity={ongoingActivity}
          setOngoingActivity={setOngoingActivity}
          ongoingElapsed={ongoingElapsed}
          isCreator={isCreator}
          leaving={leaving}
          onLeaveActivity={askLeave}
          onDeleteActivity={askDeleteActivity}
          incomingMessages={incomingMessages}
          currentUser={user}
          selectedZone={selectedZone}
          isZoneCreator={isZoneCreator}
          deletingZone={deletingZone}
          onHideZone={() => handleHideZone(selectedZone)}
          onDeleteZone={askDeleteZone}
          nearbyUsersFiltered={nearbyUsersFiltered}
          friendsOnly={friendsOnly}
          sheetState={sheetState}
          selectedOpen={selectedOpen}
          canJoin={canCreateActivity}
          onJoined={handleJoined}
          onRequested={handleRequested}
          onNotice={showToast}
          openPreset={openPreset}
          onCreateOpen={canCreateActivity ? handleCreateOpen : null}
          onInviteFriends={handleInviteFriends}
        />
      </BottomSheet>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {confirm && createPortal(
        <ConfirmDialog
          title={confirm.title}
          text={confirm.text}
          confirmLabel={confirm.confirmLabel}
          loadingLabel={confirm.loadingLabel}
          loading={confirming}
          onConfirm={runConfirm}
          onCancel={() => setConfirm(null)}
        />,
        document.body,
      )}

      {showFilters && (
        <MapFilters filters={filters} onChange={setFilters} onClose={() => setShowFilters(false)} />
      )}

      {showOnboarding && <Onboarding onDone={() => setShowOnboarding(false)} />}
    </div>
  );
}
