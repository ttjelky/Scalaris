import { useEffect, useState } from 'react';
import { openSocket } from '../lib/socket';

/**
 * Видалені ігрові зони в реальному часі (для всіх, хто дивиться на карту).
 * Перепідключається сам — див. lib/socket.js.
 *
 * @returns {{ deletedZoneIds: Set<number> }}
 */
export default function useZoneSocket() {
  const [deletedZoneIds, setDeletedZoneIds] = useState(() => new Set());

  useEffect(() => {
    const socket = openSocket('zones/', {
      onMessage: (data) => {
        if (data.type === 'zone_deleted' && data.activity_id) {
          setDeletedZoneIds((prev) => new Set([...prev, data.activity_id]));
        }
      },
    });
    return () => socket.close();
  }, []);

  return { deletedZoneIds };
}
