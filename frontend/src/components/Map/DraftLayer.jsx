import { Circle, Marker, Polyline, useMapEvents } from 'react-leaflet';
import { makeActivityPin, makeCheckpointIcon } from './icons';

const LINE = { color: '#121212', weight: 4, dashArray: '1, 10', lineCap: 'round' };
const ZONE = { color: '#a9a4f2', fillColor: '#a9a4f2', fillOpacity: 0.22, weight: 2 };
const PIN = {
  gathering: makeActivityPin('gathering', { mine: true, big: true }),
  zone: makeActivityPin('zone', { mine: true, big: true }),
};

/**
 * Активність, яку саме створюють, — прямо на головній карті.
 * @param {{ type, points: [number, number][], radius, editable, onTap, onMove }} props
 *   editable — крок «Де»: торкання карти ставить точку, точки можна тягнути
 */
export default function DraftLayer({ type, points, radius, editable, onTap, onMove }) {
  useMapEvents({
    click: (e) => { if (editable) onTap([e.latlng.lat, e.latlng.lng]); },
  });

  return (
    <>
      {type === 'zone' && points[0] && <Circle center={points[0]} radius={radius} className="map-zone" pathOptions={ZONE} interactive={false} />}
      {type === 'cross' && points.length > 1 && <Polyline positions={points} className="map-route" pathOptions={LINE} interactive={false} />}
      {points.map((point, i) => (
        <Marker
          key={i}
          position={point}
          icon={type === 'cross' ? makeCheckpointIcon(i + 1, true, false) : PIN[type]}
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
