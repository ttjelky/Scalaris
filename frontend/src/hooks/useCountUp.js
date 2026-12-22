import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

const DURATION_MS = 1100;

/** Число, що «накручується» від нуля; з «менше анімації» — одразу готове. */
export default function useCountUp(target) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    let frame = 0;
    let startedAt = null;
    const step = (now) => {
      startedAt ??= now;
      const p = Math.min(1, (now - startedAt) / DURATION_MS);
      setValue(target * (1 - (1 - p) ** 4));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return value;
}
