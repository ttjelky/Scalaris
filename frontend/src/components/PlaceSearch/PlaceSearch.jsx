import { useState } from 'react';
import { PLACE_GROUPS, placesAround, usePlacesReady } from '../../lib/places';
import { formatMeters } from '../../utils/activity';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import PlaceBadge from '../ActivityGlyph/PlaceBadge';
import styles from './PlaceSearch.module.css';

/**
 * Справжні місця на видимій частині карти: пошук за назвою, групи, список за відстанню.
 * @param {{ from, groups?, chips?, limit?, exclude?, onSelect }} props
 *   groups — з чого почати (наприклад, кав'ярні для «Кави»); chips — чи показувати вибір груп
 */
export default function PlaceSearch({ from, groups = null, chips = false, limit = 30, exclude = [], onSelect }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(null);
  const ready = usePlacesReady();

  if (!ready) {
    return <p className={styles.empty}>{t('Місця на цій карті недоступні. Просто торкнись потрібної точки.')}</p>;
  }

  // набрали назву — шукаємо серед усіх груп, а не лише підказаних
  const wanted = group ? [group] : query.trim() ? null : groups;
  const places = placesAround(from, { query, groups: wanted, limit: limit + exclude.length })
    .filter((p) => !exclude.some(([lat, lng]) => lat === p.point[0] && lng === p.point[1]))
    .slice(0, limit);

  return (
    <div className={styles.wrap}>
      <input
        type="search"
        className={styles.input}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Enter у пошуку не має надсилати форму створення
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        placeholder={t('Назва місця')}
        aria-label={t('Знайти місце')}
      />
      {chips && (
        <div className={styles.chips} role="group" aria-label={t('Які місця')}>
          {PLACE_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              className={`${styles.chip} ${group === g.id ? styles.chipOn : ''}`}
              style={{ '--tone': `var(--place-${g.id})` }}
              onClick={() => setGroup(group === g.id ? null : g.id)}
            >
              <ActivityGlyph id={g.glyph} size={16} />
              {t(g.label)}
            </button>
          ))}
        </div>
      )}
      {places.length === 0 ? (
        <p className={styles.empty}>{t('На цій частині карти такого немає. Посунь карту або наблизь її.')}</p>
      ) : (
        <ul className={styles.list} aria-label={t('Місця поруч')}>
          {places.map((place) => (
            <li key={place.id}>
              <button type="button" className={styles.row} onClick={() => onSelect(place)}>
                <PlaceBadge group={place.group} size={36} />
                <span className={styles.text}>
                  <span className={styles.name}>{place.name || t(place.type)}</span>
                  <span className={styles.meta}>
                    {[place.name && t(place.type), place.meters != null && formatMeters(place.meters)].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
