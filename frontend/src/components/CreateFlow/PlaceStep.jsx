import { t } from '../../i18n';
import form from '../../styles/sheetForm.module.css';
import FieldError from '../ActivityForms/FieldError';
import { CloseIcon, LocateIcon } from '../icons';
import styles from './CreateFlow.module.css';

const MIN_RADIUS = 20;
const MAX_RADIUS = 500;

/** «Де»: сама карта — головна, тут лише підказка й дрібні дії. */
export default function PlaceStep({ type, points, radius, onRadius, onRemove, onLocate, canLocate, error }) {
  const isCross = type === 'cross';
  return (
    <>
      <p className={styles.lead}>
        {isCross
          ? t('Торкайся карти там, де мають бути чекпоінти. Точки можна тягнути.')
          : t('Торкнись карти або перетягни мітку.')}
      </p>

      {isCross ? (
        points.length > 0 && (
          <ul className={styles.route} aria-label={t('Маршрут')}>
            {points.map((_, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={styles.routeStop}
                  onClick={() => onRemove(i)}
                  aria-label={t('Видалити чекпоінт {n}', { n: i + 1 })}
                >
                  {i + 1}
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <button type="button" className={styles.locate} onClick={onLocate} disabled={!canLocate}>
          <LocateIcon size={16} />
          {t('Моя позиція')}
        </button>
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
    </>
  );
}
