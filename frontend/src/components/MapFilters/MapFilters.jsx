import { createPortal } from 'react-dom';
import useDialog from '../../hooks/useDialog';
import { DEFAULT_FILTERS } from '../../lib/mapFilters';
import { t } from '../../i18n';
import styles from './MapFilters.module.css';

const LAYERS = [
  { id: 'gathering', label: 'Збори' },
  { id: 'cross', label: 'Кроси' },
  { id: 'quest', label: 'Квести' },
  { id: 'zone', label: 'Ігрові зони' },
];

/** Картка фільтрів карти: люди (усі / лише друзі) і типи активностей. */
export default function MapFilters({ filters, onChange, onClose }) {
  const ref = useDialog(onClose);
  const set = (patch) => onChange({ ...filters, ...patch });

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        ref={ref}
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-label={t('Що показувати на карті')}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className={styles.title}>{t('Що показувати на карті')}</h2>

        <p className={styles.label}>{t('Люди')}</p>
        <div className={styles.segmented}>
          {[
            { v: 'all', label: t('Усі'), on: filters.people && !filters.friendsOnly },
            { v: 'friends', label: t('Лише друзі'), on: filters.people && filters.friendsOnly },
            { v: 'none', label: t('Нікого'), on: !filters.people },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              aria-pressed={o.on}
              className={`${styles.segment} ${o.on ? styles.segmentActive : ''}`}
              onClick={() => set({ people: o.v !== 'none', friendsOnly: o.v === 'friends' })}
            >
              {o.label}
            </button>
          ))}
        </div>

        <p className={styles.label}>{t('Активності')}</p>
        <div className={styles.chips}>
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={filters[l.id]}
              className={`${styles.chip} ${filters[l.id] ? styles.chipOn : ''}`}
              style={{ '--tone': `var(--tone-${l.id})` }}
              onClick={() => set({ [l.id]: !filters[l.id] })}
            >
              {t(l.label)}
            </button>
          ))}
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.reset} onClick={() => onChange(DEFAULT_FILTERS)}>
            {t('Скинути')}
          </button>
          <button type="button" className={styles.done} onClick={onClose}>{t('Готово')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
