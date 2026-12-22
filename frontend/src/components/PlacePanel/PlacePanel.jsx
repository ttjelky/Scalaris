import { activityGlyph, MEETUPS } from '../../lib/activities';
import { metersBetween } from '../../lib/geo';
import { placeGroup } from '../../lib/places';
import { formatStart } from '../../lib/time';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import styles from './PlacePanel.module.css';

// активність «у цьому місці», якщо її точка не далі
const HERE_M = 70;

const HERE_LABEL = {
  coffee: 'Випити кави тут', food: 'Поїсти тут', walk: 'Прогулятися тут', ball: 'Грати тут',
  workout: 'Тренуватися тут', games: 'Настілки тут', culture: 'Піти сюди разом', '': 'Зібратися тут',
};

/**
 * Місце з карти: що тут уже відбувається і що можна почати саме тут.
 * onStart(type, kind) — почати активність; null, якщо зараз уже є своя.
 */
export default function PlacePanel({ place, activities, zones, onOpen, onZone, onStart }) {
  const isHere = (item) => metersBetween(place.point, [item.latitude, item.longitude]) <= HERE_M;
  const here = [
    ...activities.filter(isHere).map((a) => ({
      key: a.id, glyph: activityGlyph(a), tone: a.category, title: a.title,
      note: a.live_status === 'pending' && a.scheduled_at ? formatStart(a.scheduled_at) : t('вже йде'),
      open: () => onOpen(a),
    })),
    ...zones.filter(isHere).map((z) => ({
      key: z.id, glyph: 'zone', tone: 'zone', title: z.title,
      note: z.present_count > 0 ? t('зараз тут {n}', { n: z.present_count }) : z.schedule || t('Ігрова зона'),
      open: () => onZone(z),
    })),
  ];

  const [main, ...rest] = placeGroup(place.group).kinds;
  const others = [...rest, ...MEETUPS.map((m) => m.kind).filter((k) => k !== main && !rest.includes(k))]
    .map((kind) => MEETUPS.find((m) => m.kind === kind));

  return (
    <div className={styles.wrap}>
      {here.length > 0 && (
        <section>
          <h3 className={styles.label}>{t('Тут відбувається')}</h3>
          <ul className={styles.here}>
            {here.map((item) => (
              <li key={item.key}>
                <button type="button" className={styles.event} style={{ '--tone': `var(--pin-${item.tone})` }} onClick={item.open}>
                  <span className={styles.eventGlyph}><ActivityGlyph id={item.glyph} size={20} /></span>
                  <span className={styles.eventText}>
                    <strong>{item.title}</strong>
                    <span>{item.note}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {onStart ? (
        <>
          <button type="button" className={styles.main} onClick={() => onStart('gathering', main)}>
            <ActivityGlyph id={main || 'gathering'} size={22} />
            {t(HERE_LABEL[main])}
          </button>
          <section>
            <h3 className={styles.label}>{t('Або щось інше')}</h3>
            <div className={styles.chips}>
              {others.map((m) => (
                <button key={m.kind} type="button" className={styles.chip} onClick={() => onStart('gathering', m.kind)}>
                  <ActivityGlyph id={m.kind || 'gathering'} size={16} />
                  {t(m.label)}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3 className={styles.label}>{t('Почати звідси')}</h3>
            <div className={styles.chips}>
              {[['hunt', 'Полювання'], ['cross', 'Крос']].map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  className={`${styles.chip} ${styles.toned}`}
                  style={{ '--tone': `var(--pin-${type})` }}
                  onClick={() => onStart(type, '')}
                >
                  <ActivityGlyph id={type} size={16} />
                  {t(label)}
                </button>
              ))}
            </div>
          </section>
          <button type="button" className={styles.zone} onClick={() => onStart('zone', '')}>
            <span className={styles.zoneGlyph}><ActivityGlyph id="zone" size={20} /></span>
            <span className={styles.eventText}>
              <strong>{t('Тут постійно грають')}</strong>
              <span>{t('Додати ігрову зону: розклад, чат і хто зараз на місці')}</span>
            </span>
          </button>
        </>
      ) : (
        <p className={styles.note}>{t('Спочатку заверши поточну активність')}</p>
      )}
    </div>
  );
}
