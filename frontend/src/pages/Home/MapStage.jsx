import { t } from '../../i18n';
import MapView from '../../components/Map/MapView';
import styles from './Home.module.css';

/** Карта або те, що замість неї: пошук позиції чи пояснення, чому її немає. */
export default function MapStage({ mapRef, position, loading, error, ...mapProps }) {
  return (
    <div className={`${styles.mapWrap} ${mapProps.draft ? styles.drafting : ''}`}>
      {loading && (
        <div className={styles.overlayState}>
          <div className="lane" aria-hidden="true"><span className="lane__dot" /></div>
          <p>{t('Визначаємо твою геопозицію…')}</p>
        </div>
      )}
      {!loading && error && <div className={styles.overlayState}><p>{error}</p></div>}
      {!loading && !error && position && <MapView ref={mapRef} position={position} {...mapProps} />}
    </div>
  );
}
