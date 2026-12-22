import { t } from '../../i18n';
import { LocateIcon, SlidersIcon } from '../icons';
import styles from './TopBar.module.css';

/** Дві кнопки карти: «де я» і меню з фільтрами та видимістю. */
export default function MapButtons({ tipSide, position, filtersActive = 0, onRecenter, onOpenFilters }) {
  const tip = (text) => ({ 'data-tip': text, ...(tipSide ? { 'data-tip-side': tipSide } : {}) });

  return (
    <>
      <button
        type="button"
        className={styles.mapButton}
        onClick={onRecenter}
        disabled={!position}
        aria-label={t('Показати мою геопозицію')}
        {...tip(t('Де я'))}
      >
        <LocateIcon />
      </button>
      <button
        type="button"
        className={`${styles.mapButton} ${filtersActive ? styles.mapButtonActive : ''}`}
        onClick={onOpenFilters}
        aria-label={t('Що показувати на карті')}
        {...tip(t('Що показувати на карті'))}
      >
        <SlidersIcon />
        {filtersActive > 0 && <span className={styles.filterCount}>{filtersActive}</span>}
      </button>
    </>
  );
}
