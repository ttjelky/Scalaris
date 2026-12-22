import { bearing, metersBetween } from '../lib/geo';
import { nextCheckpoint } from '../lib/participants';

/** Наступний чекпоінт (у полюванні — найближче місце), скільки до нього і в який бік. */
export default function useNextCheckpoint(activity, me, position) {
  const checkpoint = nextCheckpoint(activity, me?.passed_checkpoints, position);
  if (!checkpoint || !position) return { checkpoint, meters: null, bearing: null };
  const target = [checkpoint.latitude, checkpoint.longitude];
  return { checkpoint, meters: metersBetween(position, target), bearing: bearing(position, target) };
}
