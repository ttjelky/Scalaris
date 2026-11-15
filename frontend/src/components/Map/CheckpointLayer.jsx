import { Marker, Polyline, Tooltip } from 'react-leaflet';

import { makeCheckpointIcon } from './icons';
import useOsrmRoute from './useOsrmRoute';
import './CheckpointLayer.module.css';

// Колір маршруту — від --ink через CSS (.map-route), щоб у темній темі лінія
// ставала світлою
const ROUTE_PATH_OPTIONS = {
  color: '#121212',
  className: 'map-route',
  weight: 4,
  opacity: 0.8,
  lineCap: 'round',
  dashArray: '1, 10',
};

export default function CheckpointLayer({ checkpoints, currentCheckpointId, passedCheckpointIds, userPosition }) {
  const currentCheckpoint = checkpoints?.find((cp) => cp.id === currentCheckpointId) || null;
  const currentCheckpointPos = currentCheckpoint
    ? [currentCheckpoint.latitude, currentCheckpoint.longitude]
    : null;
  const routeCoords = useOsrmRoute(userPosition, currentCheckpointPos, Boolean(currentCheckpointId));

  if (!checkpoints || checkpoints.length === 0) return null;

  return (
    <>
      {checkpoints.map((cp) => {
        const isCurrent = cp.id === currentCheckpointId;
        const isPassed = passedCheckpointIds.includes(cp.id);
        return (
          <Marker
            key={`cp-${cp.id}`}
            position={[cp.latitude, cp.longitude]}
            icon={makeCheckpointIcon(cp.order, isCurrent, isPassed)}
          >
            {!isCurrent && (
              <Tooltip permanent direction="top" offset={[0, -18]} className="map-checkpoint-label">
                #{cp.order}
              </Tooltip>
            )}
          </Marker>
        );
      })}

      {routeCoords && (
        <Polyline positions={routeCoords} pathOptions={ROUTE_PATH_OPTIONS} />
      )}
    </>
  );
}
