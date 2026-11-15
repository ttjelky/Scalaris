import { Marker } from 'react-leaflet';
import { makeOpenActivityIcon } from './icons';

/** Відкриті активності поруч — пігулки з кількістю місць; клік відкриває деталі. */
export default function OpenActivitiesLayer({ activities, onSelect }) {
  if (!activities?.length) return null;
  return activities.map((activity) => (
    <Marker
      key={`${activity.id}-${activity.spots_left}-${activity.my_status}`}
      position={[activity.latitude, activity.longitude]}
      icon={makeOpenActivityIcon(activity)}
      title={activity.title}
      keyboard
      eventHandlers={{ click: () => onSelect?.(activity) }}
    />
  ));
}
