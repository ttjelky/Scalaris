import { useEffect, useState } from 'react';
import { fetchWeather, hourAt, weatherIcon } from '../../lib/weather';
import { t } from '../../i18n';
import styles from './WeatherChip.module.css';

/** Погода на місці й у час активності + попередження про дощ, спеку, мороз чи вітер. */
export default function WeatherChip({ lat, lng, at }) {
  const [hour, setHour] = useState(null);
  // година, на яку потрібен прогноз (null — зараз); ключ ефекту — рядок, щоб не перезапитувати щорендеру
  const atKey = at ? new Date(at).toISOString().slice(0, 13) : 'now';

  useEffect(() => {
    if (lat == null || lng == null) return undefined;
    let cancelled = false;
    fetchWeather(lat, lng)
      .then((data) => {
        const when = atKey === 'now' ? new Date() : new Date(`${atKey}:00:00Z`);
        if (!cancelled) setHour(hourAt(data, when));
      })
      .catch(() => { if (!cancelled) setHour(null); });
    return () => { cancelled = true; };
  }, [lat, lng, atKey]);

  if (!hour) return null;

  const warning =
    hour.rain >= 50 ? t('Ймовірний дощ — візьми куртку')
      : hour.temp >= 30 ? t('Спека — візьми воду')
        : hour.temp <= -5 ? t('Мороз — одягнись тепліше')
          : hour.wind >= 40 ? t('Сильний вітер')
            : null;

  return (
    <div className={`${styles.chip} ${warning ? styles.warn : ''}`} role="note">
      <span aria-hidden="true">{weatherIcon(hour.code)}</span>
      <span className={styles.temp}>{hour.temp}°</span>
      {hour.rain > 0 && <span className={styles.meta}>{t('опади {n}%', { n: hour.rain })}</span>}
      {warning && <span className={styles.warning}>· {warning}</span>}
    </div>
  );
}
