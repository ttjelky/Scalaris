import WeatherChip from '../WeatherChip/WeatherChip';
import { startDate } from '../../lib/activityOptions';
import { t } from '../../i18n';
import styles from '../../styles/sheetForm.module.css';

const WHEN = [
  { value: 'now', label: 'Зараз' },
  { value: '30', label: 'За 30 хв' },
  { value: '60', label: 'За годину' },
  { value: 'custom', label: 'Обрати час' },
];

function localInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Спільний блок форм: назва, коли, де саме (опційно), відкритість і місця.
 * @param {{ value, onChange, errors, showPlace, titlePlaceholder, weatherAt: [lat,lng] | null }} props
 */
export default function ActivityOptions({ value, onChange, errors = {}, showPlace, titlePlaceholder, weatherAt }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const start = startDate(value);
  const now = new Date();

  return (
    <>
      <div className={styles.field}>
        <label htmlFor="activity-title">{t('Назва')}</label>
        <input
          id="activity-title"
          type="text"
          maxLength={120}
          value={value.title}
          placeholder={titlePlaceholder}
          onChange={(e) => set({ title: e.target.value })}
        />
      </div>

      <div className={styles.field}>
        <label>{t('Коли')}</label>
        <div className={styles.durationRow} role="radiogroup" aria-label={t('Коли')}>
          {WHEN.map((w) => (
            <button
              key={w.value}
              type="button"
              role="radio"
              aria-checked={value.when === w.value}
              className={`${styles.durationPill} ${value.when === w.value ? styles.durationPillActive : ''}`}
              onClick={() => set({
                when: w.value,
                custom: w.value === 'custom' && !value.custom ? localInputValue(new Date(Date.now() + 2 * 3600000)) : value.custom,
              })}
            >
              {t(w.label)}
            </button>
          ))}
        </div>
        {value.when === 'custom' && (
          <input
            type="datetime-local"
            aria-label={t('Дата й час старту')}
            value={value.custom}
            min={localInputValue(now)}
            onChange={(e) => set({ custom: e.target.value })}
          />
        )}
        {errors.when && <div className={styles.fieldError}>{errors.when}</div>}
        {weatherAt && <WeatherChip lat={weatherAt[0]} lng={weatherAt[1]} at={start} />}
      </div>

      {showPlace && (
        <div className={styles.field}>
          <label htmlFor="activity-place">{t('Де саме')}</label>
          <input
            id="activity-place"
            type="text"
            maxLength={120}
            value={value.placeName}
            placeholder={t('Напр. біля входу в парк')}
            onChange={(e) => set({ placeName: e.target.value })}
          />
        </div>
      )}

      <div className={styles.field}>
        <label>{t('Хто може прийти')}</label>
        <div className={styles.filterToggle}>
          <button
            type="button"
            className={`${styles.filterBtn} ${!value.isOpen ? styles.filterBtnActive : ''}`}
            onClick={() => set({ isOpen: false })}
            aria-pressed={!value.isOpen}
          >
            {t('За запрошенням')}
          </button>
          <button
            type="button"
            className={`${styles.filterBtn} ${value.isOpen ? styles.filterBtnActive : ''}`}
            onClick={() => set({ isOpen: true })}
            aria-pressed={value.isOpen}
          >
            {t('Відкрита для всіх')}
          </button>
        </div>
        {value.isOpen && (
          <>
            <p className={styles.hint}>{t('Її побачать на карті всі поруч і зможуть приєднатися.')}</p>
            <div className={styles.stepperRow}>
              <span>{t('Місць')}</span>
              <div className={styles.stepper}>
                <button
                  type="button"
                  aria-label={t('Менше місць')}
                  onClick={() => set({ maxParticipants: Math.max(1, value.maxParticipants - 1) })}
                >−</button>
                <span aria-live="polite">{value.maxParticipants}</span>
                <button
                  type="button"
                  aria-label={t('Більше місць')}
                  onClick={() => set({ maxParticipants: Math.min(20, value.maxParticipants + 1) })}
                >+</button>
              </div>
            </div>
            <label className={styles.noTimeLimitToggle}>
              <input
                type="checkbox"
                checked={value.requiresApproval}
                onChange={(e) => set({ requiresApproval: e.target.checked })}
              />
              {t('Я схвалюю кожного, хто хоче приєднатися')}
            </label>
          </>
        )}
      </div>
    </>
  );
}
