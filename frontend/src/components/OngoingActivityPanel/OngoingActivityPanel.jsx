import { useState } from 'react';
import { formatDurationLong, participantStatus } from '../../utils/activity';
import { t } from '../../i18n';
import ActivityChat from '../ActivityChat/ActivityChat';
import InviteMore from '../InviteMore/InviteMore';
import styles from '../BottomSheet/BottomSheet.module.css';

const MEDALS = ['🥇', '🥈', '🥉'];

function Avatar({ person, img, fallback }) {
  return person.avatar ? (
    <img src={person.avatar} alt="" className={img} />
  ) : (
    <span className={fallback}>{person.username?.slice(0, 1).toUpperCase()}</span>
  );
}

function TimeLine({ activity, elapsed, kind }) {
  if (activity.duration_seconds) {
    return t('Залишилось {time}.', {
      time: formatDurationLong(Math.max(0, activity.duration_seconds * 1000 - elapsed)),
    });
  }
  return t('{kind} триває вже {time}.', { kind, time: formatDurationLong(elapsed) });
}

export default function OngoingActivityPanel({
  ongoingActivity,
  setOngoingActivity,
  ongoingElapsed,
  isCreator,
  leaving,
  onLeave,
  onDelete,
  incomingMessages,
  currentUser,
  nearbyUsers,
}) {
  const [tab, setTab] = useState('people');
  const [inviting, setInviting] = useState(false);
  const participants = ongoingActivity.participants || [];
  const me = participants.find((p) => p.id === currentUser?.id);
  const isLive = ongoingActivity.live_status === 'active';

  return (
    <div className={styles.ongoingWrap}>
      {ongoingActivity.category === 'quest' && (
        <QuestBoard activity={ongoingActivity} elapsed={ongoingElapsed} />
      )}

      {ongoingActivity.category === 'cross' && (
        <>
          <p className={styles.heroText}>
            <TimeLine activity={ongoingActivity} elapsed={ongoingElapsed} kind={t('Крос')} />
          </p>
          <p className={styles.ongoingParticipantsTitle}>{t('Мій маршрут')}</p>
          <div className={styles.checkpointProgress} aria-label={t('Пройдені чекпоінти')}>
            {(ongoingActivity.checkpoints || []).map((cp) => {
              const passed = (me?.passed_checkpoints || []).includes(cp.id);
              return (
                <div
                  key={cp.id}
                  className={`${styles.checkpointStep} ${passed ? styles.checkpointStepPassed : ''}`}
                  aria-label={passed ? t('Чекпоінт {n} пройдено', { n: cp.order }) : t('Чекпоінт {n}', { n: cp.order })}
                >
                  <span className={styles.checkpointStepNumber}>{cp.order}</span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {ongoingActivity.category === 'gathering' && (
        <p className={styles.heroText}>
          {t('«{title}» триває вже {time}. Коли дійдеш до точки, тебе позначить «на місці».', {
            title: ongoingActivity.title || t('Збір'),
            time: formatDurationLong(ongoingElapsed),
          })}
        </p>
      )}

      {/* ---------- Вкладки: учасники / чат ---------- */}
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'people'}
          className={`${styles.tab} ${tab === 'people' ? styles.tabActive : ''}`}
          onClick={() => setTab('people')}
        >
          {t('Учасники')} <span className={styles.tabCount}>{participants.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chat'}
          className={`${styles.tab} ${tab === 'chat' ? styles.tabActive : ''}`}
          onClick={() => setTab('chat')}
        >
          {t('Чат')}
        </button>
      </div>

      {tab === 'people' ? (
        <div className={styles.ongoingParticipantsList} role="tabpanel">
          {participants.length === 0 ? (
            <div className={styles.emptyState}>{t('Поки нікого — чекаємо відповідей на запрошення.')}</div>
          ) : (
            participants.map((p) => {
              const status = participantStatus(p.status);
              const total = (ongoingActivity.checkpoints || []).length;
              return (
                <div key={p.id} className={styles.ongoingParticipant}>
                  <Avatar person={p} img={styles.ongoingParticipantAvatarImg} fallback={styles.ongoingParticipantAvatar} />
                  <span className={styles.ongoingParticipantName}>
                    {p.username}
                    {p.is_creator && <span className={styles.creatorMark}> · {t('автор')}</span>}
                  </span>
                  {ongoingActivity.category === 'cross' && total > 0 && (
                    <span className={styles.questLeaderKm}>{(p.passed_checkpoints || []).length}/{total}</span>
                  )}
                  <span className={`${styles.ongoingParticipantStatus} ${styles[status.className] || ''}`}>
                    {status.label}
                  </span>
                </div>
              );
            })
          )}

          {isCreator && isLive && (
            <button type="button" className={styles.inviteBtn} onClick={() => setInviting(true)}>
              {t('+ Запросити ще')}
            </button>
          )}
        </div>
      ) : (
        <div role="tabpanel">
          <ActivityChat
            activityId={ongoingActivity.id}
            currentUser={currentUser}
            incoming={incomingMessages}
            readOnly={!isLive}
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
          activity={ongoingActivity}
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

function QuestBoard({ activity, elapsed }) {
  const sorted = [...(activity.participants || [])].sort((a, b) => (b.distance_km || 0) - (a.distance_km || 0));
  const hasAnyDistance = sorted.some((p) => p.distance_km > 0);
  return (
    <>
      <p className={styles.heroText}>
        <TimeLine activity={activity} elapsed={elapsed} kind={t('Квест')} />{' '}
        {!hasAnyDistance && t('Рухайся — кожен метр рахується.')}
      </p>
      <p className={styles.ongoingParticipantsTitle}>{t('Таблиця лідерів')}</p>
      <div className={styles.questLeaderboard}>
        {sorted.map((p, i) => (
          <div key={p.id} className={`${styles.questLeaderRow} ${i < 3 && hasAnyDistance ? styles[`questPlace${i + 1}`] : ''}`}>
            <span className={styles.questPlace}>{hasAnyDistance ? (MEDALS[i] || `${i + 1}`) : '·'}</span>
            <Avatar person={p} img={styles.questLeaderAvatar} fallback={styles.questLeaderAvatarFallback} />
            <span className={styles.questLeaderName}>{p.username}</span>
            <span className={styles.questLeaderKm}>{t('{n} км', { n: (p.distance_km || 0).toFixed(2) })}</span>
          </div>
        ))}
      </div>
    </>
  );
}
