import { useEffect, useRef } from 'react';

const PASSED = [120, 60, 120];
const FINISHED = [200, 80, 200, 80, 400];

/**
 * Вібрація, коли сервер зарахував чекпоінт: телефон у руці чи кишені, на екран
 * під час бігу не дивляться. iPhone вібрації з браузера не підтримує — там лише onPass.
 */
export default function useCheckpointFeedback({ activityId, passed, total, onPass }) {
  const last = useRef({ activityId: null, passed: 0 });
  const onPassRef = useRef(onPass);
  useEffect(() => { onPassRef.current = onPass; });

  useEffect(() => {
    const before = last.current;
    last.current = { activityId, passed };
    // щойно відкрили застосунок посеред кросу — старі чекпоінти не святкуємо
    if (before.activityId !== activityId || passed <= before.passed) return;
    const finished = total > 0 && passed >= total;
    navigator.vibrate?.(finished ? FINISHED : PASSED);
    onPassRef.current?.({ passed, finished });
  }, [activityId, passed, total]);
}
