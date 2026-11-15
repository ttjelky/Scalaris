import { lazy, Suspense } from 'react';
import OngoingActivityPanel from '../../components/OngoingActivityPanel/OngoingActivityPanel';
import ZonePanel from '../../components/ZonePanel/ZonePanel';
import NearbyUsersList from '../../components/NearbyUsersList/NearbyUsersList';
import OpenActivityPanel from '../../components/OpenActivityPanel/OpenActivityPanel';
import sheetStyles from '../../components/BottomSheet/BottomSheet.module.css';
import { t } from '../../i18n';

const ActivityForm = lazy(() => import('../../components/ActivityForm/ActivityForm'));
const CrossActivityForm = lazy(() => import('../../components/CrossActivityForm/CrossActivityForm'));
const GameZoneForm = lazy(() => import('../../components/GameZoneForm/GameZoneForm'));
const QuestActivityForm = lazy(() => import('../../components/QuestActivityForm/QuestActivityForm'));

/**
 * Picks what the bottom sheet shows: the form for the activity currently
 * being created, the ongoing activity panel, the selected zone's panel,
 * or (by default) the nearby-people list.
 */
export default function HomeSheetContent({
  activeActivity,
  position,
  nearbyUsers,
  onCancelCreate,
  onActivityCreated,
  ongoingActivity,
  setOngoingActivity,
  ongoingElapsed,
  isCreator,
  leaving,
  onLeaveActivity,
  onDeleteActivity,
  incomingMessages,
  currentUser,
  selectedZone,
  isZoneCreator,
  deletingZone,
  onHideZone,
  onDeleteZone,
  nearbyUsersFiltered,
  friendsOnly,
  sheetState,
  selectedOpen,
  canJoin,
  onJoined,
  onRequested,
  onNotice,
  openPreset,
  onCreateOpen,
  onInviteFriends,
}) {
  if (activeActivity) {
    return (
      <Suspense fallback={<div className={sheetStyles.formLoading}>{t('Завантаження форми…')}</div>}>
        {activeActivity.id === 'cross' ? (
          <CrossActivityForm
            initialPosition={position}
            nearbyUsers={nearbyUsers}
            onCancel={onCancelCreate}
            onCreated={onActivityCreated}
          />
        ) : activeActivity.id === 'zone' ? (
          <GameZoneForm
            initialPosition={position}
            nearbyUsers={nearbyUsers}
            onCancel={onCancelCreate}
            onCreated={onActivityCreated}
          />
        ) : activeActivity.id === 'quest' ? (
          <QuestActivityForm
            initialPosition={position}
            nearbyUsers={nearbyUsers}
            onCancel={onCancelCreate}
            onCreated={onActivityCreated}
          />
        ) : (
          <ActivityForm
            initialPosition={position}
            nearbyUsers={nearbyUsers}
            onCancel={onCancelCreate}
            onCreated={onActivityCreated}
            initialOpen={openPreset}
          />
        )}
      </Suspense>
    );
  }

  if (selectedOpen) {
    return (
      <OpenActivityPanel
        activity={selectedOpen}
        canJoin={canJoin}
        onJoined={onJoined}
        onRequested={onRequested}
      />
    );
  }

  if (ongoingActivity) {
    return (
      <OngoingActivityPanel
        ongoingActivity={ongoingActivity}
        setOngoingActivity={setOngoingActivity}
        ongoingElapsed={ongoingElapsed}
        isCreator={isCreator}
        leaving={leaving}
        onLeave={onLeaveActivity}
        onDelete={onDeleteActivity}
        incomingMessages={incomingMessages}
        currentUser={currentUser}
        nearbyUsers={nearbyUsers}
        position={position}
        onNotice={onNotice}
      />
    );
  }

  if (selectedZone) {
    return (
      <ZonePanel
        selectedZone={selectedZone}
        isZoneCreator={isZoneCreator}
        deleting={deletingZone}
        onHide={onHideZone}
        onDelete={onDeleteZone}
        currentUser={currentUser}
        position={position}
      />
    );
  }

  return (
    <NearbyUsersList
      nearbyUsersFiltered={nearbyUsersFiltered}
      friendsOnly={friendsOnly}
      sheetState={sheetState}
      onCreateOpen={onCreateOpen}
      onInviteFriends={onInviteFriends}
    />
  );
}
