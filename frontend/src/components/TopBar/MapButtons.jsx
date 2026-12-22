import { t } from '../../i18n';
import { LocateIcon, SearchIcon, SlidersIcon } from '../icons';
import styles from './TopBar.module.css';

/** Кнопки карти: «де я», пошук місць і меню з фільтрами та видимістю. */
export default function MapButtons({ tipSide, position, filtersActive = 0, onRecenter, onFindPlace, onOpenFilters }) {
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
      {onFindPlace && (
        <button
          type="button"
          className={styles.mapButton}
          onClick={onFindPlace}
          disabled={!position}
          aria-label={t('Знайти місце')}
          {...tip(t('Знайти місце'))}
        >
          <SearchIcon />
        </button>
      )}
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
