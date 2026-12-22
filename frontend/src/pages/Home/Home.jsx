import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../../context/AuthContext';
import BottomSheet from '../../components/BottomSheet/BottomSheet';
import LiveScreen from '../../components/LiveScreen/LiveScreen';
import MapFilters from '../../components/MapFilters/MapFilters';
import NearbyRail from '../../components/NearbyRail/NearbyRail';
import Onboarding from '../../components/Onboarding/Onboarding';
import TopBar from '../../components/TopBar/TopBar';
import sheetStyles from '../../components/BottomSheet/BottomSheet.module.css';
import useCheckpointFeedback from '../../hooks/useCheckpointFeedback';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useZoneSocket from '../../hooks/useZoneSocket';
import { t } from '../../i18n';
import { activityLabel } from '../../lib/activities';
import { metersBetween } from '../../lib/geo';
import { activeFilterCount, shownPlaces } from '../../lib/mapFilters';
import { centerAbove } from '../../lib/mapView';
import { shouldShowOnboarding } from '../../lib/onboarding';
import { hasLiveScreen, withCreator } from '../../lib/participants';
import { MEETING_GROUPS } from '../../lib/places';
import { shareLink } from '../../lib/share';
import { walkingMinutes } from '../../lib/time';
import { formatMeters } from '../../utils/activity';
import styles from './Home.module.css';
import HomeSheetContent from './HomeSheetContent';
import useBottomSheetDrag from './hooks/useBottomSheetDrag';
import useCreateFlow, { STEPS } from './hooks/useCreateFlow';
import useFriendsFilter from './hooks/useFriendsFilter';
import useGeoTracking from './hooks/useGeoTracking';
import useMapFilters from './hooks/useMapFilters';
import useOngoingActivity from './hooks/useOngoingActivity';
import usePendingJoin from './hooks/usePendingJoin';
import useVisibility from './hooks/useVisibility';
import useZonePanel from './hooks/useZonePanel';
import MapStage from './MapStage';

// Що показати в тості після створення — для кожної активності своє
const CREATED_TOAST = {
  gathering: 'Збір створено — запрошення надіслано',
  cross: 'Крос створено — на старт!',
  zone: 'Ігрову зону додано на карту',
  quest: 'Квест почався — рахуємо кілометри',
  hunt: 'Полювання почалося — шукай місця',
};

// приблизна висота шторки на кроці «Де» — щоб мітка була над нею
const FORM_HEIGHT = 340;
const PLACE_HEIGHT = 420;
// обираючи точку, маємо бачити окремі будинки й назви
const PLACE_ZOOM = 16;
const STEP_LABEL = { place: 'Де', when: 'Коли', who: 'З ким', about: 'Про зону' };

/** Головна: карта, шторка знизу і все, що між ними. */
export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mapRef = useRef(null);

  const [toast, showToast] = useToast();
  const confirm = useConfirm();
  const [filters, setFilters] = useMapFilters();
  const [sheetState, setSheetState] = useState('collapsed');
  const [showFilters, setShowFilters] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(shouldShowOnboarding);
  const [hideNonParticipants, setHideNonParticipants] = useState(false);
  // «Що почнемо?» після кнопки «Почати»
  const [isPicking, setIsPicking] = useState(false);
  // екран кросу чи квесту згорнули до карти: номер активності, щоб наступна відкрилась знову
  const [minimizedId, setMinimizedId] = useState(null);
  // відкрита активність, обрана на карті
  const [selectedOpen, setSelectedOpen] = useState(null);
  // справжнє місце, обране на карті чи в пошуку
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [isFinding, setIsFinding] = useState(false);

  usePendingJoin();
  const visibility = useVisibility(showToast);
  const geo = useGeoTracking(isAuthenticated);
  const { position, nearbyUsers, refreshNearby } = geo;
  const flow = useCreateFlow(position);
  const { draft } = flow;
  const { deletedZoneIds } = useZoneSocket();

  const ongoing = useOngoingActivity({
    user,
    position,
    setSheetState,
    setHideNonParticipants,
    onNotice: showToast,
    // фініш — одразу на екран результатів (kudos, «додати в друзі»)
    onEnded: (activity, reason) => {
      if (reason === 'completed') navigate(`/results/${activity.id}`, { state: { justFinished: true } });
    },
  });
  const { ongoingActivity, setOngoingActivity, isCreator } = ongoing;
  const hasActivity = Boolean(ongoingActivity);
  const me = hasActivity ? withCreator(ongoingActivity).find((p) => p.id === user?.id) : null;
  const canGoLive = hasLiveScreen(ongoingActivity);
  const isLive = canGoLive && minimizedId !== ongoingActivity.id;

  useCheckpointFeedback({
    activityId: ongoingActivity?.id,
    passed: me?.passed_checkpoints?.length || 0,
    total: ongoingActivity?.checkpoints?.length || 0,
    onPass: ({ passed, finished }) => {
      if (ongoingActivity?.category === 'hunt') {
        showToast(finished ? t('Усі місця знайдено 🎉') : t('Місце знайдено — уже {n}', { n: passed }));
      } else {
        showToast(finished ? t('Фініш! Ти пройшов(ла) всі чекпоінти 🎉') : t('Чекпоінт {n} пройдено', { n: passed }));
      }
    },
  });

  const people = useFriendsFilter({ nearbyUsers, ongoingActivity, hideNonParticipants, filters });

  const zones = useZonePanel({
    activeZones: geo.activeZones,
    setActiveZones: geo.setActiveZones,
    hiddenZoneIds: geo.hiddenZoneIds,
    setHiddenZoneIds: geo.setHiddenZoneIds,
    deletedZoneIds,
    user,
    setSheetState,
    onNotice: showToast,
  });
  const { selectedZone, setSelectedZone } = zones;

  const sheet = useBottomSheetDrag({
    sheetState, setSheetState, activeActivity: draft, onCloseActiveForm: flow.close,
  });

  // відкриті активності — лише ті типи, що увімкнені у фільтрах; свою поточну не дублюємо
  const visibleOpen = useMemo(
    () => geo.openActivities.filter((a) => filters[a.category] !== false && a.id !== ongoingActivity?.id),
    [geo.openActivities, filters, ongoingActivity?.id],
  );

  // Прийшли зі сповіщень після «Прийняти» — одразу розгортаємо активність
  useEffect(() => {
    if (location.state?.openActivity && ongoingActivity?.id === location.state.openActivity) {
      setSheetState('expanded');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, ongoingActivity?.id, navigate]);

  // ---------- Шторка: у ній завжди щось одне ----------
  const picking = isPicking && sheetState === 'expanded' && !hasActivity;
  const finding = isFinding && sheetState === 'expanded';

  const openInSheet = ({ open = null, pick = false, place = null, find = false }) => {
    setSelectedZone(null);
    setSelectedOpen(open);
    setIsPicking(pick);
    setSelectedPlace(place);
    setIsFinding(find);
    setSheetState('expanded');
  };

  const closeSelection = () => {
    setIsPicking(false);
    setIsFinding(false);
    setSelectedPlace(null);
    setSelectedOpen(null);
    setSelectedZone(null);
    setSheetState('collapsed');
  };

  const startCreating = (type, options) => {
    if (hasActivity) return;
    openInSheet({});
    flow.start(type, options);
    centerAbove(mapRef.current, options?.place?.point || position, FORM_HEIGHT, PLACE_ZOOM);
  };

  const openPlace = (place) => {
    openInSheet({ place });
    centerAbove(mapRef.current, place.point, PLACE_HEIGHT);
  };
  const placeMeters = selectedPlace && position ? metersBetween(position, selectedPlace.point) : null;

  const recenter = () => centerAbove(mapRef.current, position, sheet.sheetRef.current?.offsetHeight);

  const openZone = (zone) => {
    setSelectedOpen(null);
    setIsPicking(false);
    setIsFinding(false);
    setSelectedPlace(null);
    zones.handleZoneClick(zone);
  };

  // ---------- Події активностей ----------
  const handleCreated = (activity) => {
    flow.close();
    setSheetState('collapsed');
    showToast(activity.scheduled_at ? t('Заплановано — нагадаємо перед стартом') : t(CREATED_TOAST[activity.category]));
    // зона — не «поточна активність»: вона просто з'являється на карті
    if (activity.category === 'zone') refreshNearby();
    else setOngoingActivity(activity);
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

  const handleInviteFriends = async () => {
    const result = await shareLink(window.location.origin, t('Ходімо разом — Scalaris'));
    if (result === 'copied') showToast(t('Посилання скопійовано'));
  };

  // ---------- Підтвердження небезпечних дій ----------
  const askLeave = () => confirm.ask({
    title: isCreator ? t('Скасувати активність?') : t('Вийти з активності?'),
    text: isCreator
      ? t('Активність завершиться для всіх учасників.')
      : t('Інші продовжать без тебе. Повернутися можна буде лише за новим запрошенням.'),
    confirmLabel: isCreator ? t('Так, скасувати') : t('Так, вийти'),
    loadingLabel: t('Зачекай…'),
    action: ongoing.handleLeaveActivity,
  });

  const askDeleteActivity = () => confirm.ask({
    title: t('Видалити активність?'),
    text: t('Її буде видалено разом з історією та чатом. Цю дію не можна скасувати.'),
    confirmLabel: t('Так, видалити'),
    loadingLabel: t('Видаляємо…'),
    action: ongoing.handleDeleteActivity,
  });

  const askDeleteZone = () => confirm.ask({
    title: t('Видалити зону?'),
    text: t('Зона зникне з карти для всіх. Цю дію не можна скасувати.'),
    confirmLabel: t('Так, видалити'),
    loadingLabel: t('Видаляємо…'),
    action: () => zones.handleDeleteZone(selectedZone),
  });

  const places = useMemo(() => shownPlaces(filters), [filters]);
  const shownZones = filters.zone ? zones.visibleZones : [];

  // Що видно, навіть коли шторку згорнуто
  // що саме відкрито в шторці: змінилося — показуємо з початку
  const sheetView = [
    draft && `${draft.type}-${draft.step}`, picking && 'pick', finding && 'find',
    selectedPlace?.id, selectedOpen?.id, selectedZone?.id,
  ].filter(Boolean).join('|');

  let peek = null;
  if (canGoLive && !draft && !selectedOpen && !selectedPlace && !finding) {
    peek = (
      <button type="button" className={sheetStyles.liveBtn} onClick={() => setMinimizedId(null)}>
        {t('На весь екран')}
      </button>
    );
  } else if (!hasActivity && !draft && !picking && !finding && !selectedOpen && !selectedZone && !selectedPlace) {
    peek = (
      <>
        <NearbyRail
          activities={visibleOpen}
          zones={shownZones}
          position={position}
          onOpen={(activity) => openInSheet({ open: activity })}
          onZone={openZone}
          onJoined={handleJoined}
          onRequested={(activity) => { showToast(t('Заявку надіслано — автор вирішить')); openInSheet({ open: { ...activity, my_status: 'requested' } }); refreshNearby(); }}
          onError={showToast}
        />
        <button type="button" className={sheetStyles.startBtn} onClick={() => openInSheet({ pick: true })}>
          {t('Почати')}
        </button>
      </>
    );
  }

  return (
    <div className={styles.screen}>
      <TopBar
        user={user}
        onMenuToggle={sheet.handleMenuToggle}
        mapButtons={{
          position,
          filtersActive: activeFilterCount(filters) + (visibility.visible ? 0 : 1),
          onRecenter: recenter,
          onFindPlace: draft ? null : () => openInSheet({ find: true }),
          onOpenFilters: () => setShowFilters(true),
        }}
      />

      <MapStage
        mapRef={mapRef}
        position={position}
        loading={geo.loading}
        error={geo.error}
        nearbyUsers={people.nearbyUsersFiltered}
        draft={flow.mapDraft}
        places={places}
        selectedPlace={draft ? null : selectedPlace}
        onPlace={draft ? null : openPlace}
        zones={shownZones}
        openActivities={visibleOpen}
        // поки ставлять точку, чужі маркери не перехоплюють дотик
        onOpenActivityClick={(activity) => { if (!draft) openInSheet({ open: activity }); }}
        onZoneClick={(zone) => { if (!draft) openZone(zone); }}
        gathering={ongoing.gatheringMapData}
        checkpoints={ongoing.checkpointsMapData}
        onViewProfile={(person) => navigate(`/profile/${person.id}`)}
      />

      <BottomSheet
        sheetRef={sheet.sheetRef}
        sheetState={sheetState}
        isDragging={sheet.isDragging}
        isClosing={sheet.isClosing}
        onPointerDown={sheet.handlePointerDown}
        onPointerMove={sheet.handlePointerMove}
        onPointerUp={sheet.finishDrag}
        onPointerCancel={sheet.finishDrag}
        onHeaderClick={sheet.handleHeaderClick}
        onScrimClick={() => setSheetState('collapsed')}
        hasActiveActivity={Boolean(draft)}
        activeActivityLabel={draft ? t(activityLabel({ category: draft.type, kind: draft.kind })) : ''}
        activeActivityStep={draft ? t(STEP_LABEL[STEPS[draft.type][draft.step]]) : ''}
        onFormBack={draft?.step > 0 ? () => flow.goTo(draft.step - 1) : null}
        onFormClose={sheet.closeForm}
        isPicking={picking}
        onPickClose={closeSelection}
        ongoingActivity={ongoingActivity}
        ongoingElapsed={ongoing.ongoingElapsed}
        ongoingDistanceLabel={ongoing.ongoingDistanceLabel}
        ongoingParticipantsCount={ongoing.ongoingParticipantsCount}
        selectedZone={selectedZone}
        zoneParticipantsCount={zones.zoneParticipantsCount}
        onZoneBack={closeSelection}
        isFinding={finding}
        selectedPlace={selectedPlace}
        placeSub={selectedPlace && [
          selectedPlace.name && t(selectedPlace.type),
          placeMeters != null && formatMeters(placeMeters),
          placeMeters != null && t('~{n} хв пішки', { n: walkingMinutes(placeMeters) }),
        ].filter(Boolean).join(' · ')}
        onPlaceBack={closeSelection}
        selectedOpen={selectedOpen}
        onOpenBack={closeSelection}
        nearbyCount={people.nearbyCount}
        happeningCount={visibleOpen.length + shownZones.length}
        view={sheetView}
        peek={peek}
        filterLabel={people.filterLabel}
      >
        <HomeSheetContent
          createProps={{ draft, flow, position, nearbyUsers, onLocate: () => {
            flow.movePoint(0, position);
            centerAbove(mapRef.current, position, FORM_HEIGHT);
          }, onCreated: handleCreated }}
          onPick={picking ? (type, kind) => startCreating(type, { kind }) : null}
          onFindPlace={() => openInSheet({ find: true })}
          searchProps={finding ? { from: position, groups: MEETING_GROUPS, chips: true, onSelect: openPlace } : null}
          placeProps={selectedPlace ? {
            place: selectedPlace,
            activities: visibleOpen,
            zones: shownZones,
            onOpen: (activity) => openInSheet({ open: activity }),
            onZone: openZone,
            onStart: hasActivity ? null : (type, kind) => startCreating(type, { kind, place: selectedPlace }),
          } : null}
          selectedOpen={selectedOpen}
          openProps={{ canJoin: !hasActivity, onJoined: handleJoined, onRequested: handleRequested }}
          ongoingActivity={ongoingActivity}
          ongoingProps={{
            setOngoingActivity,
            ongoingElapsed: ongoing.ongoingElapsed,
            isCreator,
            leaving: ongoing.leaving,
            onLeave: askLeave,
            onDelete: askDeleteActivity,
            incomingMessages: ongoing.incomingMessages,
            syncVersion: ongoing.syncVersion,
            currentUser: user,
            nearbyUsers,
            position,
            onNotice: showToast,
          }}
          selectedZone={selectedZone}
          zoneProps={{
            isZoneCreator: zones.isZoneCreator,
            deleting: zones.deleting,
            onHide: () => zones.handleHideZone(selectedZone),
            onDelete: askDeleteZone,
            currentUser: user,
            position,
          }}
          nearbyProps={{
            nearbyUsersFiltered: people.nearbyUsersFiltered,
            friendsOnly: people.friendsOnly,
            sheetState,
            onCreateOpen: hasActivity ? null : () => startCreating('gathering', { open: true }),
            onInviteFriends: handleInviteFriends,
          }}
        />
      </BottomSheet>

      {toast && <div className={`${styles.toast} ${isLive ? styles.toastLive : ''}`} role="status" aria-live="polite">{toast}</div>}
      {confirm.dialog}
      {showFilters && (
        <MapFilters
          filters={filters}
          onChange={setFilters}
          onClose={() => setShowFilters(false)}
          visibility={visibility}
          participants={hasActivity ? {
            only: hideNonParticipants, onToggle: () => setHideNonParticipants((prev) => !prev),
          } : null}
        />
      )}
      {isLive && !showOnboarding && (
        <LiveScreen
          activity={ongoingActivity}
          elapsed={ongoing.ongoingElapsed}
          me={me}
          position={position}
          onMap={() => { setMinimizedId(ongoingActivity.id); setSheetState('collapsed'); }}
          onMore={() => { setMinimizedId(ongoingActivity.id); setSheetState('expanded'); }}
        />
      )}
      {showOnboarding && <Onboarding onDone={() => setShowOnboarding(false)} />}
    </div>
  );
}
