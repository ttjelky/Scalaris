import { useMemo, useState } from 'react';
import { createSafetyLink, decideRequest, reportLate } from '../../api/activities';
import { formatDurationLong, formatMeters, participantStatus } from '../../utils/activity';
import { bearing, metersBetween } from '../../lib/geo';
import { joinUrl, shareLink } from '../../lib/share';
import { formatStart, untilStart, walkingMinutes } from '../../lib/time';
import useHeading, { requestCompassPermission } from '../../hooks/useHeading';
import { t } from '../../i18n';
import ActivityChat from '../ActivityChat/ActivityChat';
import InviteMore from '../InviteMore/InviteMore';
import WeatherChip from '../WeatherChip/WeatherChip';
import styles from '../BottomSheet/BottomSheet.module.css';

const MEDALS = ['🥇', '🥈', '🥉'];
const LATE_OPTIONS = [5, 10, 15];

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
  position,
  onNotice,
}) {
  const [tab, setTab] = useState('people');
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);
  // автор збору не має запрошення — показуємо його першим рядком, щоб було видно, хто веде
  const invitees = ongoingActivity.participants || [];
  const creator = ongoingActivity.creator;
  const participants = creator && !invitees.some((p) => p.id === creator.id)
    ? [{ ...creator, status: 'creator', is_creator: true }, ...invitees]
    : invitees;
  const me = participants.find((p) => p.id === currentUser?.id);
  const isLive = ongoingActivity.live_status === 'active';
  const isUpcoming = ongoingActivity.live_status === 'pending' && ongoingActivity.scheduled_at;
  const category = ongoingActivity.category;

  // ---------- Крос: наступний чекпоінт і стрілка ----------
  const nextCheckpoint = useMemo(() => {
    if (category !== 'cross') return null;
    const passed = new Set(me?.passed_checkpoints || []);
    return (ongoingActivity.checkpoints || []).find((cp) => !passed.has(cp.id)) || null;
  }, [category, me?.passed_checkpoints, ongoingActivity.checkpoints]);
  const [compassOn, setCompassOn] = useState(false);
  const heading = useHeading(compassOn && Boolean(nextCheckpoint));
  const next = nextCheckpoint && position ? {
    meters: metersBetween(position, [nextCheckpoint.latitude, nextCheckpoint.longitude]),
    bearing: bearing(position, [nextCheckpoint.latitude, nextCheckpoint.longitude]),
  } : null;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      onNotice?.(t('Не вдалося. Спробуй ще раз.'));
    } finally {
      setBusy(false);
    }
  };

  const setLate = (minutes) => run(async () => {
    await reportLate(ongoingActivity.id, minutes);
    setOngoingActivity((prev) => prev && {
      ...prev,
      participants: prev.participants.map((p) => (p.id === currentUser?.id ? { ...p, late_minutes: minutes || null } : p)),
    });
    onNotice?.(minutes ? t('Учасники знають, що ти запізнюєшся на {n} хв', { n: minutes }) : t('Позначку знято'));
  });

  const shareInvite = () => run(async () => {
    if (!ongoingActivity.share_code) return;
    const result = await shareLink(joinUrl(ongoingActivity.share_code), ongoingActivity.title);
    if (result === 'copied') onNotice?.(t('Посилання скопійовано'));
  });

  const shareSafety = () => run(async () => {
    const { data } = await createSafetyLink(ongoingActivity.id);
    const result = await shareLink(data.url, t('Де я зараз — Scalaris'));
    if (result === 'copied') onNotice?.(t('Посилання для близької людини скопійовано'));
  });

  const decide = (userId, decision) => run(async () => {
    const { data } = await decideRequest(ongoingActivity.id, userId, decision);
    setOngoingActivity(data);
  });

  return (
    <div className={styles.ongoingWrap}>
      {/* ---------- Заплановано ---------- */}
      {isUpcoming && (
        <div className={styles.upcoming}>
          <strong>{formatStart(ongoingActivity.scheduled_at)}</strong>
          {untilStart(ongoingActivity.scheduled_at)}
          {ongoingActivity.place_name ? ` · ${ongoingActivity.place_name}` : ''}
        </div>
      )}

      {!isUpcoming && category === 'quest' && (
        <QuestBoard activity={ongoingActivity} elapsed={ongoingElapsed} />
      )}

      {!isUpcoming && category === 'cross' && (
        <>
          <p className={styles.heroText}>
            <TimeLine activity={ongoingActivity} elapsed={ongoingElapsed} kind={t('Крос')} />
          </p>
          {nextCheckpoint && next && (
            <button
              type="button"
              className={styles.nextHint}
              onClick={async () => setCompassOn(await requestCompassPermission())}
              aria-label={t('До чекпоінту {n} — {d}', { n: nextCheckpoint.order, d: formatMeters(next.meters) })}
            >
              <span
                className={styles.arrow}
                style={{ transform: `rotate(${next.bearing - (heading ?? 0)}deg)` }}
                aria-hidden="true"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M12 4l6 14-6-3.5L6 18z" fill="currentColor" />
                </svg>
              </span>
              <span className={styles.nextText}>
                <strong>{t('До чекпоінту {n} — {d}', { n: nextCheckpoint.order, d: formatMeters(next.meters) })}</strong>
                <span>{heading == null ? t('Стрілка — відносно півночі. Торкнись, щоб увімкнути компас.') : t('Стрілка показує напрямок')}</span>
              </span>
            </button>
          )}
          {me?.finished_at && <p className={styles.panelNote}>{t('Фініш! Ти пройшов(ла) всі чекпоінти 🎉')}</p>}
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

      {!isUpcoming && category === 'gathering' && (
        <p className={styles.heroText}>
          {t('«{title}» триває вже {time}. Коли дійдеш до точки, тебе позначить «на місці».', {
            title: ongoingActivity.title || t('Збір'),
            time: formatDurationLong(ongoingElapsed),
          })}
        </p>
      )}

      <WeatherChip
        lat={ongoingActivity.latitude}
        lng={ongoingActivity.longitude}
        at={isUpcoming ? ongoingActivity.scheduled_at : null}
      />

      {/* ---------- Швидкі дії ---------- */}
      <div className={styles.quickRow}>
        {!isCreator && category === 'gathering' && LATE_OPTIONS.map((m) => (
          <button
            key={m}
            type="button"
            className={`${styles.quickChip} ${me?.late_minutes === m ? styles.quickChipActive : ''}`}
            onClick={() => setLate(me?.late_minutes === m ? 0 : m)}
            disabled={busy}
            aria-pressed={me?.late_minutes === m}
          >
            {t('Запізнююсь {n} хв', { n: m })}
          </button>
        ))}
        {ongoingActivity.share_code && (
          <button type="button" className={styles.quickChip} onClick={shareInvite} disabled={busy}>
            {t('Поділитися запрошенням')}
          </button>
        )}
        <button type="button" className={styles.quickChip} onClick={shareSafety} disabled={busy}>
          {t('Де я — близькій людині')}
        </button>
      </div>

      {/* ---------- Заявки на приєднання (автор) ---------- */}
      {isCreator && ongoingActivity.join_requests?.length > 0 && (
        <div className={styles.requests}>
          <p className={styles.ongoingParticipantsTitle}>{t('Хочуть приєднатися')}</p>
          {ongoingActivity.join_requests.map((r) => (
            <div key={r.id} className={styles.requestRow}>
              <span>{r.username}</span>
              <button type="button" className={styles.approveBtn} onClick={() => decide(r.id, 'approve')} disabled={busy}>
                {t('Прийняти')}
              </button>
              <button type="button" className={styles.declineBtn} onClick={() => decide(r.id, 'decline')} disabled={busy}>
                {t('Відхилити')}
              </button>
            </div>
          ))}
        </div>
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
            <div className={styles.emptyState}>
              {ongoingActivity.is_open
                ? t('Поки нікого. Відкриту активність бачать усі поруч — або поділися запрошенням.')
                : t('Поки нікого — чекаємо відповідей на запрошення.')}
            </div>
          ) : (
            participants.map((p) => {
              const status = participantStatus(p.status);
              const total = (ongoingActivity.checkpoints || []).length;
              const eta = p.status === 'accepted' ? walkingMinutes(p.distance_to_point_m) : null;
              return (
                <div key={p.id} className={styles.ongoingParticipant}>
                  <Avatar person={p} img={styles.ongoingParticipantAvatarImg} fallback={styles.ongoingParticipantAvatar} />
                  <span className={styles.ongoingParticipantName}>
                    {p.username}
                    {p.is_creator && <span className={styles.creatorMark}> · {t('автор')}</span>}
                    {p.late_minutes && <span className={styles.lateMark}> · {t('запізниться на {n} хв', { n: p.late_minutes })}</span>}
                  </span>
                  {eta && !isUpcoming && <span className={styles.eta}>{t('~{n} хв', { n: eta })}</span>}
                  {category === 'cross' && total > 0 && (
                    <span className={styles.questLeaderKm}>{(p.passed_checkpoints || []).length}/{total}</span>
                  )}
                  <span className={`${styles.ongoingParticipantStatus} ${styles[status.className] || ''}`}>
                    {status.label}
                  </span>
                </div>
              );
            })
          )}

          {isCreator && (isLive || isUpcoming) && (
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
            readOnly={!isLive && !isUpcoming}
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
  const sorted = [...(activity.participants || [])].sort(
    (a, b) => (a.suspicious - b.suspicious) || ((b.distance_km || 0) - (a.distance_km || 0)),
  );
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
            <span className={styles.questLeaderName}>
              {p.username}
              {p.suspicious && (
                <span className={styles.suspicious} title={t('Рухався(лась) надто швидко — схоже на транспорт')}> ⚠</span>
              )}
            </span>
            <span className={styles.questLeaderKm}>{t('{n} км', { n: (p.distance_km || 0).toFixed(2) })}</span>
          </div>
        ))}
      </div>
    </>
  );
}
