import { MapContainer, Marker, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import BaseMap from '../../components/Map/BaseMap';
import { makeActivityPin, makeCheckpointIcon } from '../../components/Map/icons';
import styles from './Results.module.css';

const PLANNED = { color: '#121212', weight: 4, dashArray: '1, 10', lineCap: 'round', opacity: 0.55 };
const WALKED_CASING = { weight: 11, lineCap: 'round', lineJoin: 'round' };
const WALKED = { weight: 6, lineCap: 'round', lineJoin: 'round' };

/** Пройдений шлях малюється на очах; без нього — маршрут кросу або точка збору. */
export default function RouteMap({ track, checkpoints, point, category, kind, passedOrders }) {
  const planned = checkpoints.map((c) => [c.latitude, c.longitude]);
  const all = [...track, ...planned];
  const single = all.length < 2;
  const center = all[0] || [point.latitude, point.longitude];

  return (
    <div className={styles.map}>
      <MapContainer
        {...(single ? { center, zoom: 15 } : { bounds: all, boundsOptions: { padding: [36, 36], maxZoom: 17 } })}
        zoomControl={false}
        scrollWheelZoom={false}
        className={styles.mapInner}
      >
        <BaseMap />
        {/* у полюванні порядку немає — лінія між місцями нічого не означала б */}
        {category !== 'hunt' && planned.length > 1 && <Polyline positions={planned} className="map-route" pathOptions={PLANNED} />}
        {track.length > 1 && (
          <>
            <Polyline positions={track} className="map-track-casing" pathOptions={WALKED_CASING} />
            {/* pathLength=1 — щоб анімація не залежала від довжини лінії */}
            <Polyline
              positions={track}
              className="map-track"
              pathOptions={WALKED}
              eventHandlers={{ add: (e) => e.target.getElement()?.setAttribute('pathLength', '1') }}
            />
          </>
        )}
        {checkpoints.map((c) => (
          <Marker
            key={c.id}
            position={[c.latitude, c.longitude]}
            title={c.name || undefined}
            icon={makeCheckpointIcon(c.order, passedOrders.has(c.order), false)}
          />
        ))}
        {category === 'gathering' && <Marker position={center} icon={makeActivityPin('gathering', { kind, mine: true })} />}
      </MapContainer>
    </div>
  );
}
