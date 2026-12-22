import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../../api/axios';
import useActivitySocket from '../../../hooks/useActivitySocket';
import useElapsedTime from '../../../hooks/useElapsedTime';
import { hasCheckpoints } from '../../../lib/activities';
import { metersBetween } from '../../../lib/geo';
import { nextCheckpoint } from '../../../lib/participants';
import { formatMeters } from '../../../utils/activity';
import { t } from '../../../i18n';

/**
 * Owns the full lifecycle of the "ongoing activity" (a.k.a. "Збір") view:
 * restoring it on mount, keeping it in sync over the activity WebSocket,
 * auto-expiring cross-activities client-side, leaving/deleting it, and the
 * derived data the map and sheet header need.
 *
 * @param {{
 *   user: object | null,
 *   position: [number, number] | null,
 *   setSheetState: Function,
 *   setHideNonParticipants: Function,
 * }} params
 */
export default function useOngoingActivity({ user, position, setSheetState, setHideNonParticipants, onNotice, onEnded }) {
  const [ongoingActivity, setOngoingActivity] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const ongoingElapsed = useElapsedTime(ongoingActivity?.activated_at || ongoingActivity?.started_at);

  const isCreator = ongoingActivity && user && ongoingActivity.creator?.id === user.id;

  const loadCurrent = useCallback(async () => {
    const { data } = await api.get('/activities/my-active/');
    return data || null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    // немає поточної активності або мережі — карта працює й без неї
    loadCurrent().then((data) => { if (!cancelled && data) setOngoingActivity(data); }).catch(() => {});
    return () => { cancelled = true; };
  }, [loadCurrent]);

  // Кінець кросу/квесту за часом вирішує сервер. Коли таймер на екрані дійшов
  // до нуля — питаємо сервер, а не ховаємо активність самі.
  const timeIsUp = Boolean(
    ongoingActivity?.duration_seconds && ongoingElapsed >= ongoingActivity.duration_seconds * 1000
  );
  useEffect(() => {
    if (!timeIsUp) return undefined;
    let cancelled = false;
    // годинники пристрою й сервера можуть розходитись — питаємо, доки сервер не завершить
    const check = () => loadCurrent().then((data) => {
      if (cancelled || data?.id === ongoingActivity.id) return;
      onNotice?.(t('Час вийшов — активність завершено'));
      onEnded?.(ongoingActivity, 'completed');
      setOngoingActivity(data);
      setSheetState('collapsed');
    }).catch(() => {});
    check();
    const timer = setInterval(check, 5000);
    return () => { cancelled = true; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeIsUp]);

  const {
    participants: wsParticipants,
    cancelled: wsCancelled,
    endReason,
    liveStatus: wsLiveStatus,
    incomingMessages,
    syncVersion,
  } = useActivitySocket(ongoingActivity?.id || null);

  const activityId = ongoingActivity?.id;
  const requestIds = wsParticipants.filter((p) => p.status === 'requested').map((p) => p.id).join();
  const leftElsewhere = wsParticipants.some((p) => p.id === user?.id && ['left', 'declined'].includes(p.status));

  useEffect(() => {
    if (!activityId || wsParticipants.length === 0) return;
    // заявки — не учасники: для них окремий список join_requests
    const participants = wsParticipants.filter((p) => p.status !== 'requested');
    setOngoingActivity((prev) => (prev?.id === activityId ? { ...prev, participants } : prev));
  }, [wsParticipants, activityId]);

  // нова заявка або старт запланованої — сокет шле лише сам факт, подробиці беремо в сервера
  useEffect(() => {
    if (!activityId || !(requestIds || wsLiveStatus === 'active')) return undefined;
    let cancelled = false;
    api.get(`/activities/${activityId}/`).then(({ data }) => {
      if (!cancelled) setOngoingActivity((prev) => (prev?.id === activityId ? data : prev));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [activityId, requestIds, wsLiveStatus]);

  // вийшли з активності на іншому пристрої
  useEffect(() => {
    if (!leftElsewhere) return;
    setOngoingActivity(null);
    setHideNonParticipants(false);
  }, [leftElsewhere, setHideNonParticipants]);

  useEffect(() => {
    if (wsCancelled && ongoingActivity) {
      onEnded?.(ongoingActivity, endReason);
      onNotice?.(
        endReason === 'completed'
          ? t('Активність завершено — усі на місці!')
          : t('Автор скасував активність')
      );
      setOngoingActivity(null);
      setHideNonParticipants(false);
      setSheetState('collapsed');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsCancelled]);

  const ongoingDistanceLabel = useMemo(() => {
    if (!position || !ongoingActivity) return null;
    // у кросі й полюванні йдемо до наступного чекпоінту, а не до точки старту
    const mine = (ongoingActivity.participants || []).find((p) => p.id === user?.id);
    const target = hasCheckpoints(ongoingActivity.category)
      ? nextCheckpoint(ongoingActivity, mine?.passed_checkpoints, position)
      : ongoingActivity;
    if (!target?.latitude || !target?.longitude) return null;
    return formatMeters(metersBetween(position, [target.latitude, target.longitude]));
  }, [position, ongoingActivity, user?.id]);

  const ongoingParticipantsCount = useMemo(
    // організатор теж учасник — так само, як у списку на панелі
    () => {
      const list = ongoingActivity?.participants || [];
      const creatorId = ongoingActivity?.creator?.id;
      const withCreator = creatorId && !list.some((p) => p.id === creatorId);
      return list.length + (withCreator ? 1 : 0);
    },
    [ongoingActivity]
  );

  const gatheringMapData = useMemo(() => {
    if (!ongoingActivity) return null;
    return {
      point: [ongoingActivity.latitude, ongoingActivity.longitude],
      title: ongoingActivity.title,
      category: ongoingActivity.category,
      kind: ongoingActivity.kind,
      description: ongoingActivity.description,
      radius: ongoingActivity.geofence_radius_m,
      creator: ongoingActivity.creator,
      participantCount: (ongoingActivity.participants || []).length,
      acceptedIds: (ongoingActivity.participants || [])
        .filter((p) => p.status === 'accepted' || p.status === 'arrived')
        .map((p) => p.id),
    };
  }, [ongoingActivity]);

  const checkpointsMapData = useMemo(() => {
    if (!ongoingActivity || !hasCheckpoints(ongoingActivity.category)) return null;
    const cps = ongoingActivity.checkpoints || [];
    if (cps.length === 0) return null;

    const me = (ongoingActivity.participants || []).find((p) => p.id === user?.id);
    const myPassed = me?.passed_checkpoints || [];
    const current = nextCheckpoint(ongoingActivity, myPassed, position);

    return {
      items: cps,
      currentId: current?.id || null,
      passedIds: myPassed,
      userPosition: position,
    };
  }, [ongoingActivity, user?.id, position]);

  // Помилку не ковтаємо: якщо сервер не відпустив, активність лишається на екрані
  const finish = () => {
    setOngoingActivity(null);
    setHideNonParticipants(false);
    setSheetState('collapsed');
  };

  const handleLeaveActivity = async () => {
    if (!ongoingActivity?.id || leaving) return;
    setLeaving(true);
    try {
      await api.post(`/activities/${ongoingActivity.id}/leave/`);
      onNotice?.(isCreator ? t('Активність скасовано') : t('Ти вийшов(ла) з активності'));
      finish();
    } catch {
      onNotice?.(t('Не вдалося вийти. Перевір інтернет і спробуй ще раз.'));
    } finally {
      setLeaving(false);
    }
  };

  const handleDeleteActivity = async () => {
    if (!ongoingActivity?.id || leaving) return;
    setLeaving(true);
    try {
      await api.delete(`/activities/${ongoingActivity.id}/`);
      onNotice?.(t('Активність видалено'));
      finish();
    } catch {
      onNotice?.(t('Не вдалося видалити. Спробуй ще раз.'));
    } finally {
      setLeaving(false);
    }
  };

  return {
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
    syncVersion,
  };
}
