import { useMemo, useState } from 'react';

/** Кроки створення. Квест починається там, де стоїть автор, тож місця не питає. */
export const STEPS = {
  gathering: ['place', 'when', 'who'],
  cross: ['place', 'when', 'who'],
  quest: ['when', 'who'],
  zone: ['place', 'about'],
};

// стільки чекпоінтів приймає сервер
export const MAX_CHECKPOINTS = 30;
const DEFAULT_RADIUS = 80;

/**
 * Чернетка активності: тип, крок і точки на головній карті. Живе в Home, бо її
 * ділять карта (DraftLayer) і шторка (CreateFlow).
 */
export default function useCreateFlow(position) {
  const [draft, setDraft] = useState(null);
  const patch = (change) => setDraft((prev) => prev && { ...prev, ...change(prev) });

  const start = (type, { open = false } = {}) => setDraft({
    type,
    step: 0,
    // точка одразу там, де я: часто її не треба й рухати
    points: position && (type === 'gathering' || type === 'zone') ? [position] : [],
    radius: DEFAULT_RADIUS,
    open,
  });

  const api = useMemo(() => ({
    close: () => setDraft(null),
    goTo: (step) => patch(() => ({ step })),
    setRadius: (radius) => patch(() => ({ radius })),
    removePoint: (index) => patch((d) => ({ points: d.points.filter((_, i) => i !== index) })),
    movePoint: (index, point) => patch((d) => ({ points: d.points.map((p, i) => (i === index ? point : p)) })),
    // крос збирає точки по черзі, решта мають одну
    addPoint: (point) => patch((d) => {
      if (d.type !== 'cross') return { points: [point] };
      return d.points.length >= MAX_CHECKPOINTS ? {} : { points: [...d.points, point] };
    }),
  }), []);

  const mapDraft = useMemo(() => (draft && draft.type !== 'quest' ? {
    type: draft.type,
    points: draft.points,
    radius: draft.radius,
    editable: STEPS[draft.type][draft.step] === 'place',
    onTap: api.addPoint,
    onMove: api.movePoint,
  } : null), [draft, api]);

  return { draft, mapDraft, start, ...api };
}
