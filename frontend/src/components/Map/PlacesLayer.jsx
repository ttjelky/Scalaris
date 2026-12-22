import { Marker, useMapEvents } from 'react-leaflet';
import { placeAt, pointPlace } from '../../lib/places';
import { makePlacePin } from './icons';

/**
 * Дотики до справжніх місць. Самі місця малює підкладка (lib/mapStyle.js), тож тут
 * лише питаємо, що під пальцем. Тривале натискання (права кнопка) — будь-яка точка.
 */
export default function PlacesLayer({ selected, onSelect }) {
  useMapEvents({
    click: (e) => {
      // коло ігрової зони теж передає дотик карті — воно відкриває своє
      if (!onSelect || e.originalEvent?.target?.closest?.('.leaflet-interactive')) return;
      const place = placeAt([e.latlng.lat, e.latlng.lng]);
      if (place) onSelect(place);
    },
    contextmenu: (e) => {
      const point = [e.latlng.lat, e.latlng.lng];
      onSelect?.(placeAt(point) || pointPlace(point));
    },
  });

  return selected ? (
    <Marker key={selected.id} position={selected.point} icon={makePlacePin(selected.group)} interactive={false} zIndexOffset={900} />
  ) : null;
}
