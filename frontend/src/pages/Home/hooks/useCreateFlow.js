import { useMemo, useState } from 'react';
import { hasCheckpoints } from '../../../lib/activities';

/** Кроки створення. Квест починається там, де стоїть автор, тож місця не питає. */
export const STEPS = {
  gathering: ['place', 'when', 'who'],
  cross: ['place', 'when', 'who'],
  hunt: ['place', 'when', 'who'],
  quest: ['when', 'who'],
  zone: ['place', 'about'],
};

// стільки чекпоінтів приймає сервер
export const MAX_CHECKPOINTS = 30;
const DEFAULT_RADIUS = 80;

/**
 * Чернетка активності: тип, вид, крок і точки на головній карті. names[i] — назва
 * справжнього місця, на якому стоїть points[i], або ''. Живе в Home, бо її
 * ділять карта (DraftLayer) і шторка (CreateFlow).
 */
export default function useCreateFlow(position) {
  const [draft, setDraft] = useState(null);
  const patch = (change) => setDraft((prev) => prev && { ...prev, ...change(prev) });

  const start = (type, { open = false, kind = '', place = null } = {}) => setDraft({
    type,
    kind,
    step: 0,
    // точка одразу там, де я: часто її не треба й рухати
    points: place ? [place.point] : position && (type === 'gathering' || type === 'zone') ? [position] : [],
    names: [place?.name || ''],
    radius: DEFAULT_RADIUS,
    open,
  });

  const api = useMemo(() => ({
    close: () => setDraft(null),
    goTo: (step) => patch(() => ({ step })),
    setRadius: (radius) => patch(() => ({ radius })),
    removePoint: (index) => patch((d) => ({
      points: d.points.filter((_, i) => i !== index),
      names: d.names.filter((_, i) => i !== index),
    })),
    movePoint: (index, point) => patch((d) => ({
      points: d.points.map((p, i) => (i === index ? point : p)),
      // відтягнули від місця — воно вже не там
      names: d.names.map((n, i) => (i === index ? '' : n)),
    })),
    // крос і полювання збирають точки, решта мають одну
    addPoint: (point, name = '') => patch((d) => {
      if (!hasCheckpoints(d.type)) return { points: [point], names: [name] };
      const already = d.points.some(([lat, lng]) => lat === point[0] && lng === point[1]);
      if (already || d.points.length >= MAX_CHECKPOINTS) return {};
      return { points: [...d.points, point], names: [...d.names.slice(0, d.points.length), name] };
    }),
    setPlaces: (places) => patch(() => ({ points: places.map((p) => p.point), names: places.map((p) => p.name) })),
  }), []);

  const mapDraft = useMemo(() => (draft && draft.type !== 'quest' ? {
    type: draft.type,
    kind: draft.kind,
    points: draft.points,
    radius: draft.radius,
    editable: STEPS[draft.type][draft.step] === 'place',
    onTap: api.addPoint,
    onMove: api.movePoint,
  } : null), [draft, api]);

  return { draft, mapDraft, start, ...api };
}
