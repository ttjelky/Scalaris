import useJoinActivity from '../../hooks/useJoinActivity';
import { activityGlyph } from '../../lib/activities';
import { metersBetween } from '../../lib/geo';
import { formatStart } from '../../lib/time';
import { formatMeters } from '../../utils/activity';
import { plural, t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import styles from './NearbyRail.module.css';

const SPOTS = ['місце', 'місця', 'місць'];
const GOING = ['creator', 'accepted', 'arrived'];

function openCard(activity) {
  const upcoming = activity.live_status === 'pending' && activity.scheduled_at;
  const going = GOING.includes(activity.my_status);
  const full = activity.spots_left <= 0;
  return {
    key: `open-${activity.id}`,
    type: activity.category,
    glyph: activityGlyph(activity),
    title: activity.title,
    meters: activity.distance_m,
    facts: [
      upcoming ? formatStart(activity.scheduled_at) : null,
      activity.place_name,
      going || full ? null : `${activity.spots_left} ${plural(activity.spots_left, SPOTS)}`,
    ],
    note: going ? t('Ти йдеш')
      : activity.my_status === 'requested' ? t('Чекаємо автора')
        : full ? t('Місць немає') : null,
    action: activity.requires_approval ? t('Прошусь') : t('Іду'),
    activity,
  };
}

function zoneCard(zone, position) {
  return {
    key: `zone-${zone.id}`,
    type: 'zone',
    glyph: 'zone',
    title: zone.title,
    meters: position ? metersBetween(position, [zone.latitude, zone.longitude]) : null,
    facts: [zone.present_count > 0 ? t('зараз тут {n}', { n: zone.present_count }) : zone.schedule],
    zone,
  };
}

/**
 * Що відбувається поруч: картки, які видно й у згорнутій шторці.
 * «Іду» приєднує одразу, дотик до картки відкриває подробиці.
 */
export default function NearbyRail({ activities, zones, position, onOpen, onZone, onJoined, onRequested, onError }) {
  const { join, pendingId } = useJoinActivity({ onJoined, onRequested, onError });
  const cards = [...activities.map(openCard), ...zones.map((z) => zoneCard(z, position))]
    .sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));

  if (cards.length === 0) {
    return <p className={styles.empty}>{t('Поки тихо. Почни сам(а) — інші підтягнуться.')}</p>;
  }

  return (
    <ul className={styles.rail} aria-label={t('Що відбувається поруч')}>
      {cards.map((card) => (
        <li key={card.key} className={styles.card} style={{ '--tone': `var(--pin-${card.type})` }}>
          <button
            type="button"
            className={styles.main}
            onClick={() => (card.zone ? onZone(card.zone) : onOpen(card.activity))}
          >
            <span className={styles.glyph}><ActivityGlyph id={card.glyph} size={20} /></span>
            <span className={styles.text}>
              <span className={styles.title}>{card.title}</span>
              <span className={styles.facts}>
                {[card.meters != null && formatMeters(card.meters), ...card.facts].filter(Boolean).join(' · ')}
              </span>
            </span>
          </button>
          {card.note && <span className={styles.note}>{card.note}</span>}
          {card.activity && !card.note && (
            <button
              type="button"
              className={styles.go}
              onClick={() => join(card.activity)}
              disabled={pendingId !== null}
              aria-label={`${card.action}: ${card.title}`}
            >
              {card.action}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
