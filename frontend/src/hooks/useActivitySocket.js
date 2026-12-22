import { useCallback, useEffect, useRef, useState } from 'react';
import { openSocket } from '../lib/socket';

/**
 * Live-активність: учасники (з аватаром, прогресом чекпоінтів і кілометрами
 * квесту), статус, скасування/завершення і повідомлення чату.
 *
 * Сервер шле повний опис учасника і в activity_state, і в participant_update,
 * тож заміна записів не губить аватари й прогрес.
 *
 * @param {number|null} activityId
 */
export default function useActivitySocket(activityId) {
  const [participants, setParticipants] = useState([]);
  const [liveStatus, setLiveStatus] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const [endReason, setEndReason] = useState(null);
  const [incomingMessages, setIncomingMessages] = useState([]);
  // зростає з кожним повним станом: після перепідключення чат дочитує пропущене
  const [syncVersion, setSyncVersion] = useState(0);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!activityId) return undefined;

    setParticipants([]);
    setLiveStatus('');
    setCancelled(false);
    setEndReason(null);
    setIncomingMessages([]);
    setSyncVersion(0);

    const socket = openSocket(`activity/${activityId}/`, {
      onMessage: (data) => {
        if (data.type === 'activity_state') {
          setParticipants(data.participants || []);
          setLiveStatus(data.live_status || '');
          setCancelled(false);
          setSyncVersion((v) => v + 1);
        } else if (data.type === 'participant_update' && data.participant) {
          setParticipants((prev) => {
            const idx = prev.findIndex((p) => p.id === data.participant.id);
            if (idx === -1) return [...prev, data.participant];
            const next = [...prev];
            next[idx] = { ...prev[idx], ...data.participant };
            return next;
          });
          if (data.activity_status) setLiveStatus(data.activity_status);
        } else if (data.type === 'activity_cancelled') {
          const reason = data.reason || 'cancelled';
          setCancelled(true);
          setEndReason(reason);
          setLiveStatus(reason === 'completed' ? 'completed' : 'cancelled');
        } else if (data.type === 'chat_message' && data.message) {
          setIncomingMessages((prev) => [...prev, data.message]);
        }
      },
    });
    socketRef.current = socket;

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [activityId]);

  const requestState = useCallback(() => socketRef.current?.send({ type: 'get_state' }), []);

  return { participants, liveStatus, cancelled, endReason, incomingMessages, syncVersion, requestState };
}
