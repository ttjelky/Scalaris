import L from 'leaflet';
import { activityGlyph } from '../../lib/activities';
import { glyphSvg } from '../../lib/activityGlyphs';
import { personTone } from '../../lib/personTone';
import { placeGroup } from '../../lib/places';
import styles from './icons.module.css';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function centered(size, className, html) {
  return L.divIcon({ className, html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

/** Я: лайм у чорному кільці й ореол, що дихає */
export const ownIcon = centered(26, 'leaflet-dot-icon', `<div class="${styles.ownMarker}"></div>`);

const PERSON_AVATAR_SIZE = 36;
const ACCEPTED_AVATAR_SIZE = 40;

export function makePersonIcon(person, isAccepted) {
  // друг зараз на активності — кільце тону цієї активності
  const motion = person.in_activity ? ` ${styles.personInMotion}` : '';
  const ringClass = (isAccepted ? styles.personAvatarAccepted : '') + motion;
  const initial = escapeHtml((person.username || '?').slice(0, 1).toUpperCase());
  const photo = person.avatar
    ? `<img src="${escapeHtml(person.avatar)}" class="${styles.personAvatarImg}" alt="" />`
    : '';
  const tone = person.in_activity ? `--tone: var(--tone-${escapeHtml(person.in_activity.category)});` : '';
  const online = person.is_online ? `<i class="${styles.personOnline}"></i>` : '';

  return centered(
    isAccepted ? ACCEPTED_AVATAR_SIZE : PERSON_AVATAR_SIZE,
    'leaflet-avatar-icon',
    `<div class="${styles.personPin}" style="${tone}--person: ${personTone(person.id)}">
       <div class="${styles.personAvatarWrap} ${ringClass}"><span class="${styles.personAvatarFallback}">${initial}</span>${photo}</div>${online}
     </div>`,
  );
}

const CLUSTER_SIZE = 40;

export function makeClusterIcon(count, hasAccepted) {
  const ringClass = hasAccepted ? styles.clusterAccepted : '';
  return centered(CLUSTER_SIZE, 'leaflet-cluster-icon', `<div class="${styles.clusterMarker} ${ringClass}">${count}</div>`);
}

// Маркер активності: у кожного типу своя форма, тон і малюнок, тож їх
// видно здалеку й без кольору. Гострий кінець стоїть точно на місці.
const PIN_W = 46;
const PIN_H = 54;
const PIN_SHAPES = {
  // крапля
  gathering: 'M23 52C17 45 4 35 4 21.5a19 19 0 0 1 38 0C42 35 29 45 23 52z',
  // вимпел
  cross: 'M11 3h24a8 8 0 0 1 8 8v21a8 8 0 0 1-8 8h-6l-6 12-6-12h-6a8 8 0 0 1-8-8V11a8 8 0 0 1 8-8z',
  // шестикутник
  zone: 'M23 2.5 41 12v20.5L29 40l-6 12-6-12-12-7.5V12z',
  // іскра
  quest: 'M23 2l5.6 4.8 7.3-.6 1.6 7.1 6 4.2-3 6.7 1.8 7.1-6.7 2.7L29 40l-6 12-6-12-6.6-6-6.7-2.7 1.8-7.1-3-6.7 6-4.2 1.6-7.1 7.3.6z',
  // заокруглений ромб
  hunt: 'M23 2.5c1.7 0 3.1.7 4.3 1.9l13.3 13.3a6 6 0 0 1 0 8.6L29 38l-6 14-6-14L5.4 26.3a6 6 0 0 1 0-8.6L18.7 4.4C19.9 3.2 21.3 2.5 23 2.5z',
};

/** kind — вид збору: форма й тон ті самі, малюнок свій */
export function makeActivityPin(category, { kind = '', badge = '', mine = false, live = false, big = false } = {}) {
  const shape = PIN_SHAPES[category] || PIN_SHAPES.gathering;
  const classes = [styles.pin, mine && styles.pinMine, live && styles.pinLive, big && styles.pinBig].filter(Boolean).join(' ');
  return L.divIcon({
    className: 'leaflet-dot-icon',
    html: `<div class="${classes}" style="--tone: var(--pin-${escapeHtml(category)})">
             <svg class="${styles.pinShape}" viewBox="0 0 46 54" aria-hidden="true"><path d="${shape}"/></svg>
             <span class="${styles.pinGlyph}">${glyphSvg(activityGlyph({ category, kind }), 20)}</span>
             ${badge ? `<span class="${styles.pinBadge}">${escapeHtml(badge)}</span>` : ''}
           </div>`,
    iconSize: [PIN_W, PIN_H],
    iconAnchor: [PIN_W / 2, PIN_H - 2],
  });
}

/** Точка мого поточного збору */
export const gatheringIcon = makeActivityPin('gathering', { mine: true, live: true, big: true });

/** Обране місце: крапля тону групи, щоб не сплутати з активністю */
export function makePlacePin(group) {
  return L.divIcon({
    className: 'leaflet-dot-icon',
    html: `<div class="${styles.pin} ${styles.pinBig} ${styles.pinMine}" style="--tone: var(--place-${escapeHtml(group)})">
             <svg class="${styles.pinShape}" viewBox="0 0 46 54" aria-hidden="true"><path d="${PIN_SHAPES.gathering}"/></svg>
             <span class="${styles.pinGlyph}">${glyphSvg(placeGroup(group).glyph, 20)}</span>
           </div>`,
    iconSize: [PIN_W, PIN_H],
    iconAnchor: [PIN_W / 2, PIN_H - 2],
  });
}

const CHECKPOINT_SIZE = 34;

export function makeCheckpointIcon(order, isCurrent, isPassed) {
  let className = styles.checkpointMarker;
  if (isCurrent) className += ` ${styles.checkpointMarkerCurrent}`;
  else if (isPassed) className += ` ${styles.checkpointMarkerPassed}`;
  return centered(CHECKPOINT_SIZE, 'leaflet-checkpoint-icon', `<div class="${className}">${order}</div>`);
}

/** Відкрита активність: маркер типу і скільки людей уже йде, «3/8» */
export function makeOpenActivityIcon(activity) {
  const taken = activity.max_participants - activity.spots_left;
  return makeActivityPin(activity.category, {
    kind: activity.kind,
    badge: `${taken}/${activity.max_participants}`,
    mine: Boolean(activity.my_status) && activity.my_status !== 'declined',
    live: activity.live_status === 'active',
  });
}
