import { useEffect, useRef, useState } from 'react';
import { Marker } from 'react-leaflet';
import { metersBetween } from '../../lib/geo';
import { prefersReducedMotion } from '../../lib/motion';

const DURATION_MS = 1200;
// далі, ніж людина могла пройти між оновленнями, — переставляємо одразу
const MAX_GLIDE_M = 1500;

/** Маркер, що пливе до нової позиції, а не перестрибує. */
export default function SmoothMarker({ position, children, ...props }) {
  const markerRef = useRef(null);
  // Marker сам переставляє себе, коли міняється position, — тож даємо йому лише першу
  const [initial] = useState(position);
  const [lat, lng] = position;

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return undefined;
    const from = marker.getLatLng();
    if (from.lat === lat && from.lng === lng) return undefined;
    if (prefersReducedMotion() || metersBetween([from.lat, from.lng], [lat, lng]) > MAX_GLIDE_M) {
      marker.setLatLng([lat, lng]);
      return undefined;
    }
    let frame = 0;
    let startedAt = null;
    const step = (now) => {
      startedAt ??= now;
      const p = Math.min(1, (now - startedAt) / DURATION_MS);
      const eased = 1 - (1 - p) ** 3;
      marker.setLatLng([from.lat + (lat - from.lat) * eased, from.lng + (lng - from.lng) * eased]);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [lat, lng]);

  return <Marker ref={markerRef} position={initial} {...props}>{children}</Marker>;
}
