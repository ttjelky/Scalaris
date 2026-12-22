import { useEffect } from 'react';

/** Не дає екрану згаснути: із заблокованим екраном браузер перестає стежити за позицією. */
export default function useWakeLock(enabled) {
  useEffect(() => {
    if (!enabled || !navigator.wakeLock) return undefined;
    let lock = null;
    let cancelled = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) next.release();
        else lock = next;
      } catch {
        // режим економії батареї — обійдемося без цього
      }
    };
    request();
    // система знімає блокування, щойно вкладку сховали
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release();
    };
  }, [enabled]);
}
