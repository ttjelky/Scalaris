import { useEffect, useState } from 'react';

/**
 * Куди дивиться телефон (градуси від півночі) — для стрілки до чекпоінту.
 * null — компаса немає (ПК) або дозволу не дали; тоді стрілка показує
 * напрямок відносно півночі.
 */
export default function useHeading(enabled) {
  const [heading, setHeading] = useState(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return undefined;
    const onOrient = (e) => {
      const value = typeof e.webkitCompassHeading === 'number'
        ? e.webkitCompassHeading
        : (e.absolute && typeof e.alpha === 'number' ? 360 - e.alpha : null);
      if (value != null) setHeading(value);
    };
    const event = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(event, onOrient);
    return () => window.removeEventListener(event, onOrient);
  }, [enabled]);

  return heading;
}

/** iOS просить дозвіл на компас — лише з дотику користувача */
export async function requestCompassPermission() {
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') {
    try {
      return (await D.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}
