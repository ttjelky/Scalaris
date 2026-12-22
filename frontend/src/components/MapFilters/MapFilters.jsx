import { createPortal } from 'react-dom';
import useDialog from '../../hooks/useDialog';
import { DEFAULT_FILTERS, placeKey } from '../../lib/mapFilters';
import { PLACE_GROUPS } from '../../lib/places';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import styles from './MapFilters.module.css';

const LAYERS = [
  { id: 'gathering', label: 'Збори' },
  { id: 'cross', label: 'Кроси' },
  { id: 'quest', label: 'Квести' },
  { id: 'hunt', label: 'Полювання' },
  { id: 'zone', label: 'Ігрові зони' },
];

function Switch({ checked, onChange, disabled, label, hint }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={styles.switchRow} onClick={onChange} disabled={disabled}>
      <span className={styles.switchText}>
        {label}
        <span className={styles.switchHint}>{hint}</span>
      </span>
      <span className={styles.switch} aria-hidden="true" />
    </button>
  );
}

/**
 * Єдине меню карти: чи видно мене, яких людей і які активності показувати.
 * @param participants — лише під час активності: { only, onToggle }
 */
export default function MapFilters({ filters, onChange, onClose, visibility, participants }) {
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

        <Switch
          checked={visibility.visible}
          onChange={visibility.toggle}
          disabled={visibility.toggling}
          label={t('Мене видно на карті')}
          hint={visibility.visible ? t('Інші бачать тебе поруч') : t('Тебе зараз ніхто не бачить')}
        />
        {participants && (
          <Switch
            checked={participants.only}
            onChange={participants.onToggle}
            label={t('Тільки учасники')}
            hint={t('Сховати решту людей, поки триває активність')}
          />
        )}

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
              style={{ '--tone': `var(--pin-${l.id})` }}
              onClick={() => set({ [l.id]: !filters[l.id] })}
            >
              <ActivityGlyph id={l.id} size={16} />
              {t(l.label)}
            </button>
          ))}
        </div>

        <p className={styles.label}>{t('Місця')}</p>
        <div className={styles.chips}>
          {PLACE_GROUPS.map((g) => {
            const key = placeKey(g.id);
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={filters[key]}
                className={`${styles.chip} ${filters[key] ? styles.chipOn : ''}`}
                style={{ '--tone': `var(--place-${g.id})` }}
                onClick={() => set({ [key]: !filters[key] })}
              >
                <ActivityGlyph id={g.glyph} size={16} />
                {t(g.label)}
              </button>
            );
          })}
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
