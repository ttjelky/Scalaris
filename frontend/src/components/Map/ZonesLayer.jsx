import { Fragment } from 'react';
import { Circle, Marker } from 'react-leaflet';
import { makeActivityPin } from './icons';

// Колір кола задає CSS (.map-zone в icons.module.css) від токена --pin-zone —
// тут лише запасний, на випадок якщо стилі ще не підвантажились
const ZONE_PATH_OPTIONS = {
  color: '#a9a4f2',
  fillColor: '#a9a4f2',
  fillOpacity: 0.18,
  weight: 2,
};

export default function ZonesLayer({ zones, onZoneClick }) {
  if (!zones || zones.length === 0) return null;

  return zones.map((zone) => {
    const live = zone.present_count > 0;
    const select = { click: () => onZoneClick?.(zone) };
    return (
      <Fragment key={`${zone.id}-${live}`}>
        <Circle
          center={[zone.latitude, zone.longitude]}
          radius={zone.radius || 80}
          className={live ? 'map-zone map-zone--live' : 'map-zone'}
          pathOptions={ZONE_PATH_OPTIONS}
          eventHandlers={select}
        />
        {/* число на маркері — скільки людей у зоні просто зараз */}
        <Marker
          position={[zone.latitude, zone.longitude]}
          icon={makeActivityPin('zone', { live, badge: live ? String(zone.present_count) : '' })}
          title={zone.title}
          eventHandlers={select}
        />
      </Fragment>
    );
  });
}
