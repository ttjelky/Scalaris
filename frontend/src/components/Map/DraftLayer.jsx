import { useMemo } from 'react';
import { Circle, Marker, Polyline, useMapEvents } from 'react-leaflet';
import { hasCheckpoints } from '../../lib/activities';
import { placeAt } from '../../lib/places';
import { makeActivityPin, makeCheckpointIcon } from './icons';

const LINE = { color: '#121212', weight: 4, dashArray: '1, 10', lineCap: 'round' };
const ZONE = { color: '#a9a4f2', fillColor: '#a9a4f2', fillOpacity: 0.22, weight: 2 };

/**
 * Активність, яку саме створюють, — прямо на головній карті.
 * @param {{ type, kind, points: [number, number][], radius, editable, onTap, onMove }} props
 *   editable — крок «Де»: торкання карти ставить точку, точки можна тягнути;
 *   onTap(point, name) — торкнулись справжнього місця, то стаємо точно на нього
 */
export default function DraftLayer({ type, kind, points, radius, editable, onTap, onMove }) {
  useMapEvents({
    click: (e) => {
      if (!editable) return;
      const point = [e.latlng.lat, e.latlng.lng];
      const place = placeAt(point);
      onTap(place?.point || point, place?.name || '');
    },
  });
  const pin = useMemo(() => makeActivityPin(type, { kind, mine: true, big: true }), [type, kind]);

  return (
    <>
      {type === 'zone' && points[0] && <Circle center={points[0]} radius={radius} className="map-zone" pathOptions={ZONE} interactive={false} />}
      {type === 'cross' && points.length > 1 && <Polyline positions={points} className="map-route" pathOptions={LINE} interactive={false} />}
      {points.map((point, i) => (
        <Marker
          key={i}
          position={point}
          icon={hasCheckpoints(type) ? makeCheckpointIcon(i + 1, true, false) : pin}
          draggable={editable}
          autoPan
          zIndexOffset={1000}
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = e.target.getLatLng();
              onMove(i, [lat, lng]);
            },
          }}
        />
      ))}
    </>
  );
}
