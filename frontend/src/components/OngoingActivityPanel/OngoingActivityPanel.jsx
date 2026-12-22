import { useState } from 'react';
import { hasCheckpoints } from '../../lib/activities';
import { withCreator } from '../../lib/participants';
import { formatStart, untilStart } from '../../lib/time';
import { formatDurationLong } from '../../utils/activity';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import ActivityChat from '../ActivityChat/ActivityChat';
import styles from '../BottomSheet/BottomSheet.module.css';
import InviteMore from '../InviteMore/InviteMore';
import WeatherChip from '../WeatherChip/WeatherChip';
import CrossProgress from './CrossProgress';
import JoinRequests from './JoinRequests';
import ParticipantsList from './ParticipantsList';
import QuestBoard from './QuestBoard';
import QuickActions from './QuickActions';

function Tab({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={`${styles.tab} ${active ? styles.tabActive : ''}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Верх панелі: скільки до старту, прогрес кросу, таблиця квесту або стан збору */
function Progress({ activity, elapsed, isUpcoming, me, position }) {
  if (isUpcoming) {
    return (
      <div className={styles.upcoming}>
        <strong>{formatStart(activity.scheduled_at)}</strong>
        {untilStart(activity.scheduled_at)}
        {activity.place_name ? ` · ${activity.place_name}` : ''}
      </div>
    );
  }
  if (activity.category === 'quest') return <QuestBoard activity={activity} elapsed={elapsed} />;
  if (hasCheckpoints(activity.category)) {
    return <CrossProgress activity={activity} elapsed={elapsed} me={me} position={position} />;
  }
  return (
    <p className={styles.heroText}>
      {t('«{title}» триває вже {time}. Коли дійдеш до точки, тебе позначить «на місці».', {
        title: activity.title || t('Збір'),
        time: formatDurationLong(elapsed),
      })}
    </p>
  );
}

export default function OngoingActivityPanel({
  ongoingActivity: activity,
  setOngoingActivity,
  ongoingElapsed,
  isCreator,
  leaving,
  onLeave,
  onDelete,
  incomingMessages,
  syncVersion,
  currentUser,
  nearbyUsers,
  position,
  onNotice,
}) {
  const [tab, setTab] = useState('people');
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);

  const participants = withCreator(activity);
  const me = participants.find((p) => p.id === currentUser?.id);
  const isUpcoming = Boolean(activity.live_status === 'pending' && activity.scheduled_at);
  const isOver = !['active', 'pending'].includes(activity.live_status);

  // спільна обгортка дій: блокує кнопки й показує пояснення сервера
  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      onNotice(parseApiError(err, { fallback: t('Не вдалося. Спробуй ще раз.') }).generalError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.ongoingWrap}>
      <Progress activity={activity} elapsed={ongoingElapsed} isUpcoming={isUpcoming} me={me} position={position} />

      <WeatherChip
        lat={activity.latitude}
        lng={activity.longitude}
        at={isUpcoming ? activity.scheduled_at : null}
      />

      <QuickActions
        activity={activity}
        setActivity={setOngoingActivity}
        me={me}
        canBeLate={!isCreator && activity.category === 'gathering'}
        busy={busy}
        run={run}
        onNotice={onNotice}
      />

      {isCreator && <JoinRequests activity={activity} setActivity={setOngoingActivity} busy={busy} run={run} />}

      <div className={styles.tabs} role="tablist">
        <Tab active={tab === 'people'} onClick={() => setTab('people')}>
          {t('Учасники')} <span className={styles.tabCount}>{participants.length}</span>
        </Tab>
        <Tab active={tab === 'chat'} onClick={() => setTab('chat')}>{t('Чат')}</Tab>
      </div>

      {tab === 'people' ? (
        <ParticipantsList
          participants={participants}
          activity={activity}
          isUpcoming={isUpcoming}
          onInvite={isCreator && !isOver ? () => setInviting(true) : null}
        />
      ) : (
        <div role="tabpanel">
          <ActivityChat
            activityId={activity.id}
            currentUser={currentUser}
            incoming={incomingMessages}
            syncVersion={syncVersion}
            readOnly={isOver}
            position={position}
          />
        </div>
      )}

      <div className={styles.panelActions}>
        {isCreator ? (
          <>
            <button type="button" className={styles.leaveBtn} onClick={onLeave} disabled={leaving}>
              {t('Скасувати активність')}
            </button>
            <button type="button" className={styles.textDanger} onClick={onDelete} disabled={leaving}>
              {t('Видалити назавжди')}
            </button>
          </>
        ) : (
          <button type="button" className={styles.leaveBtn} onClick={onLeave} disabled={leaving}>
            {leaving ? t('Виходимо…') : t('Вийти з активності')}
          </button>
        )}
      </div>

      {inviting && (
        <InviteMore
          activity={activity}
          nearbyUsers={nearbyUsers}
          onClose={() => setInviting(false)}
          onInvited={(updated) => {
            setOngoingActivity(updated);
            setInviting(false);
          }}
        />
      )}
    </div>
  );
}
