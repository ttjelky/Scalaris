import { hasCheckpoints, placesForKind } from '../../lib/activities';
import { MEETING_GROUPS, randomHunt, usePlacesReady } from '../../lib/places';
import { t } from '../../i18n';
import form from '../../styles/sheetForm.module.css';
import FieldError from '../ActivityForms/FieldError';
import PlaceSearch from '../PlaceSearch/PlaceSearch';
import { CloseIcon, LocateIcon, PinIcon } from '../icons';
import styles from './CreateFlow.module.css';

const MIN_RADIUS = 20;
const MAX_RADIUS = 500;
const HUNT_SIZE = 5;
const HUNT_GROUPS = ['culture', 'nature', 'cafe', 'food'];

const LEAD = {
  cross: 'Торкайся карти там, де мають бути чекпоінти. Точки можна тягнути.',
  hunt: 'Обери місця, які треба обійти, — на карті або зі списку. Порядок не важливий.',
};

/** «Де»: торкнутися карти або обрати справжнє місце поруч. */
export default function PlaceStep({
  type, kind, points, names, position, radius, onRadius, onAdd, onPlaces, onRemove, onLocate, error,
}) {
  const many = hasCheckpoints(type);
  const forKind = placesForKind(kind);
  const suggested = { hunt: HUNT_GROUPS, zone: ['sport', 'nature'] }[type] || (forKind.length ? forKind : MEETING_GROUPS);
  const withPlaces = usePlacesReady();
  const from = position || points[0];

  return (
    <>
      <p className={styles.lead}>{t(LEAD[type] || 'Торкнись карти або обери місце поруч.')}</p>

      {many && points.length > 0 && (
        <ul className={styles.route} aria-label={type === 'hunt' ? t('Обрані місця') : t('Маршрут')}>
          {points.map((point, i) => (
            <li key={point.join()}>
              <button
                type="button"
                className={styles.routeStop}
                onClick={() => onRemove(i)}
                aria-label={names[i]
                  ? t('Прибрати: {name}', { name: names[i] })
                  : t('Видалити чекпоінт {n}', { n: i + 1 })}
              >
                <span className={styles.routeName}>{names[i] || i + 1}</span>
                <CloseIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {type === 'hunt' && withPlaces && (
        <button
          type="button"
          className={styles.locate}
          onClick={() => {
            const places = randomHunt(from, HUNT_SIZE);
            if (places.length > 1) onPlaces(places);
          }}
        >
          {t('Випадкові місця')}
        </button>
      )}

      {!many && (
        <div className={styles.chosen}>
          {points.length > 0 && (
            <p className={styles.chosenName}>
              <PinIcon size={18} />
              <span>{names[0] || t('Точка на карті')}</span>
            </p>
          )}
          <button type="button" className={styles.locate} onClick={onLocate} disabled={!position}>
            <LocateIcon size={16} />
            {t('Моя позиція')}
          </button>
        </div>
      )}

      {type === 'zone' && (
        <div className={form.field}>
          <label htmlFor="zone-radius">{t('Радіус: {n} м', { n: radius })}</label>
          <input
            id="zone-radius"
            type="range"
            min={MIN_RADIUS}
            max={MAX_RADIUS}
            step={10}
            value={radius}
            onChange={(e) => onRadius(Number(e.target.value))}
            className={form.slider}
          />
        </div>
      )}
      <FieldError>{error}</FieldError>

      {withPlaces && (
        <PlaceSearch
          from={from}
          groups={suggested}
          limit={8}
          exclude={points}
          onSelect={(place) => onAdd(place.point, place.name || t(place.type))}
        />
      )}
    </>
  );
}
