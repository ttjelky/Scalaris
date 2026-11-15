import { Circle } from 'react-leaflet';

import './ZonesLayer.module.css';

// Колір кола задає CSS (.map-zone в icons.module.css) від токена --accent —
// тут лише запасний, на випадок якщо стилі ще не підвантажились
const ZONE_PATH_OPTIONS = {
  color: '#c6f135',
  fillColor: '#c6f135',
  fillOpacity: 0.18,
  weight: 2,
  className: 'map-zone',
};

export default function ZonesLayer({ zones, onZoneClick }) {
  if (!zones || zones.length === 0) return null;

  return zones.map((zone) => (
    <Circle
      key={zone.id}
      center={[zone.latitude, zone.longitude]}
      radius={zone.radius || 80}
      pathOptions={ZONE_PATH_OPTIONS}
      eventHandlers={{
        click: () => onZoneClick?.(zone),
      }}
    />
  ));
}
