import { Circle, Marker, Polyline, Tooltip } from 'react-leaflet';

import { gatheringIcon } from './icons';
import useOsrmRoute from './useOsrmRoute';
import './GatheringLayer.module.css';

import { t } from '../../i18n';
// Колір кола задає CSS (.map-zone в icons.module.css) від токена --pin-zone —
// тут лише запасний, на випадок якщо стилі ще не підвантажились
const ZONE_PATH_OPTIONS = {
  color: '#a9a4f2',
  fillColor: '#a9a4f2',
  fillOpacity: 0.18,
  weight: 2,
};

// Колір маршруту — від --ink через CSS (.map-route), щоб у темній темі лінія
// ставала світлою
const ROUTE_PATH_OPTIONS = {
  color: '#121212',
  weight: 4,
  opacity: 0.8,
  lineCap: 'round',
  dashArray: '1, 10',
};

export default function GatheringLayer({ gathering, position }) {
  const isZone = gathering?.category === 'zone';
  // у кросу власні маркери чекпоінтів, квест іде за людиною — точка потрібна лише збору
  const hasPoint = gathering?.category === 'gathering' || !gathering?.category;
  const routeCoords = useOsrmRoute(
    position,
    gathering?.point,
    Boolean(gathering?.point) && hasPoint,
  );

  if (!gathering || !(isZone || hasPoint)) return null;

  return (
    <>
      {isZone ? (
        <Circle
          center={gathering.point}
          radius={gathering.radius || 80}
          className="map-zone"
          pathOptions={ZONE_PATH_OPTIONS}
        />
      ) : (
        <Marker position={gathering.point} icon={gatheringIcon}>
          <Tooltip permanent direction="top" offset={[0, -60]} className="map-gathering-label">
            {gathering.title || t('Збір')}
          </Tooltip>
        </Marker>
      )}

      {routeCoords && (
        <Polyline positions={routeCoords} className="map-route" pathOptions={ROUTE_PATH_OPTIONS} />
      )}
    </>
  );
}
