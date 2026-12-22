import { useMemo } from 'react';
import { bearing, metersBetween } from '../lib/geo';

/** Наступний чекпоінт кросу, скільки до нього і в який бік. */
export default function useNextCheckpoint(activity, me, position) {
  const passedIds = me?.passed_checkpoints;
  const checkpoint = useMemo(() => {
    const passed = new Set(passedIds || []);
    return (activity?.checkpoints || []).find((cp) => !passed.has(cp.id)) || null;
  }, [passedIds, activity?.checkpoints]);

  if (!checkpoint || !position) return { checkpoint, meters: null, bearing: null };
  const target = [checkpoint.latitude, checkpoint.longitude];
  return { checkpoint, meters: metersBetween(position, target), bearing: bearing(position, target) };
}
