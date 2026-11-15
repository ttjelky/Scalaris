import { useEffect, useMemo, useState } from 'react';
import api from '../../../api/axios';
import useActivitySocket from '../../../hooks/useActivitySocket';
import useElapsedTime from '../../../hooks/useElapsedTime';
import { haversineDistanceKm, formatDistance } from '../../../utils/activity';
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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/activities/my-active/');
        if (!cancelled && data) {
          setOngoingActivity(data);
        }
      } catch {
        // немає поточної активності або мережа — карта працює й без неї
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Кінець кросу/квесту за часом вирішує сервер. Коли таймер на екрані дійшов
  // до нуля — питаємо сервер, а не ховаємо активність самі.
  const timeIsUp = Boolean(
    ongoingActivity?.duration_seconds && ongoingElapsed >= ongoingActivity.duration_seconds * 1000
  );
  useEffect(() => {
    if (!timeIsUp) return undefined;
    let cancelled = false;
    api.get('/activities/my-active/').then(({ data }) => {
      if (cancelled) return;
      if (!data || data.id !== ongoingActivity?.id) {
        onNotice?.(t('Час вийшов — активність завершено'));
        if (ongoingActivity) onEnded?.(ongoingActivity, 'completed');
        setOngoingActivity(data || null);
        setSheetState('collapsed');
      }
    }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeIsUp]);

  const {
    participants: wsParticipants,
    cancelled: wsCancelled,
    endReason,
    incomingMessages,
  } = useActivitySocket(ongoingActivity?.id || null);

  useEffect(() => {
    if (!ongoingActivity?.id) return;
    if (wsParticipants.length > 0) {
      setOngoingActivity((prev) => (prev && prev.id === ongoingActivity.id ? { ...prev, participants: wsParticipants } : prev));
    }
  }, [wsParticipants, ongoingActivity?.id]);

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
    if (!position || !ongoingActivity?.latitude || !ongoingActivity?.longitude) return null;
    const km = haversineDistanceKm(position, [ongoingActivity.latitude, ongoingActivity.longitude]);
    return formatDistance(km);
  }, [position, ongoingActivity]);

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
    if (!ongoingActivity || ongoingActivity.category !== 'cross') return null;
    const cps = ongoingActivity.checkpoints || [];
    if (cps.length === 0) return null;

    const me = (ongoingActivity.participants || []).find((p) => p.id === user?.id);
    const myPassed = me?.passed_checkpoints || [];
    const current = cps.find((cp) => !myPassed.includes(cp.id)) || null;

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
  };
}
