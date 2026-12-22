import { useEffect, useMemo, useState } from 'react';
import { Marker, Popup, Tooltip, useMap } from 'react-leaflet';

import Avatar from '../Avatar/Avatar';
import { makeClusterIcon, makePersonIcon } from './icons';
import SmoothMarker from './SmoothMarker';
import styles from './ClusterLayer.module.css';

const CLUSTER_PIXEL_RADIUS = 34;

function clusterPeople(map, people, radiusPx) {
  const points = people.map((person) => ({
    person,
    pt: map.latLngToContainerPoint([person.latitude, person.longitude]),
  }));

  const used = new Array(points.length).fill(false);
  const groups = [];

  for (let i = 0; i < points.length; i += 1) {
    if (used[i]) continue;
    used[i] = true;
    const group = [points[i]];

    for (let j = i + 1; j < points.length; j += 1) {
      if (used[j]) continue;
      const dx = points[i].pt.x - points[j].pt.x;
      const dy = points[i].pt.y - points[j].pt.y;
      if (Math.sqrt(dx * dx + dy * dy) <= radiusPx) {
        used[j] = true;
        group.push(points[j]);
      }
    }

    groups.push(group);
  }

  return groups;
}

function PersonMarker({ person, isAccepted, showLabel, onSelect }) {
  // нова іконка — лише коли змінився вигляд, а не на кожне оновлення позиції
  const look = [person.username, person.avatar, person.is_online, person.in_activity?.category, isAccepted].join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const icon = useMemo(() => makePersonIcon(person, isAccepted), [look, person.id]);

  return (
    <SmoothMarker
      position={[person.latitude, person.longitude]}
      icon={icon}
      eventHandlers={{ click: () => onSelect(person) }}
    >
      {showLabel && (
        <Tooltip permanent direction="top" offset={[0, -18]} className="map-user-label">
          {person.username}
        </Tooltip>
      )}
    </SmoothMarker>
  );
}

export default function ClusterLayer({ people, acceptedIds, showLabels, onSelectPerson }) {
  const map = useMap();
  const [groups, setGroups] = useState([]);

  useEffect(() => {
    const recompute = () => setGroups(clusterPeople(map, people, CLUSTER_PIXEL_RADIUS));
    recompute();
    map.on('zoomend', recompute);
    map.on('moveend', recompute);
    return () => {
      map.off('zoomend', recompute);
      map.off('moveend', recompute);
    };
  }, [map, people]);

  return groups.map((group) => {
    if (group.length === 1) {
      const { person } = group[0];
      return (
        <PersonMarker
          key={person.id}
          person={person}
          isAccepted={acceptedIds.includes(person.id)}
          showLabel={showLabels}
          onSelect={onSelectPerson}
        />
      );
    }

    const clusterId = group
      .map(({ person }) => person.id)
      .sort()
      .join('-');
    const centerLat = group.reduce((sum, { person }) => sum + person.latitude, 0) / group.length;
    const centerLng = group.reduce((sum, { person }) => sum + person.longitude, 0) / group.length;
    const hasAccepted = group.some(({ person }) => acceptedIds.includes(person.id));

    return (
      <Marker
        key={clusterId}
        position={[centerLat, centerLng]}
        icon={makeClusterIcon(group.length, hasAccepted)}
      >
        <Popup className={styles.clusterPopup} closeButton={false}>
          <div className={styles.clusterPopupList}>
            {group.map(({ person }) => (
              <button
                key={person.id}
                type="button"
                className={styles.clusterPopupItem}
                onClick={() => onSelectPerson(person)}
              >
                <span
                  className={`${styles.clusterPopupAvatarWrap} ${
                    acceptedIds.includes(person.id) ? styles.personAvatarAccepted : ''
                  }`}
                >
                  <Avatar person={person} img={styles.clusterPopupAvatarImg} fallback={styles.clusterPopupAvatarFallback} />
                </span>
                <span className={styles.clusterPopupName}>{person.username}</span>
              </button>
            ))}
          </div>
        </Popup>
      </Marker>
    );
  });
}
