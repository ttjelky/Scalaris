import { hasCheckpoints } from '../../lib/activities';
import { startDate } from '../../lib/activityOptions';
import { t } from '../../i18n';
import form from '../../styles/sheetForm.module.css';
import FieldError from '../ActivityForms/FieldError';
import WeatherChip from '../WeatherChip/WeatherChip';
import styles from './CreateFlow.module.css';

const WHEN = [
  { value: 'now', label: 'Зараз' },
  { value: '30', label: 'За 30 хв' },
  { value: '60', label: 'За годину' },
  { value: 'custom', label: 'Обрати час' },
];
const DURATIONS = [10, 15, 20, 30, 60];
// місця треба ще знайти — коротше за пів години не встигнути
const HUNT_DURATIONS = [30, 60, 120, 180];

function localInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Choice({ label, options, value, onChange }) {
  return (
    <div className={form.field}>
      <span className={styles.label}>{label}</span>
      <div className={form.durationRow} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={`${form.durationPill} ${value === o.value ? form.durationPillActive : ''}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** «Коли»: старт, а для кросу, квесту й полювання — ще й скільки триває. */
export default function WhenStep({ type, options, onChange, minutes, onMinutes, weatherAt, errors }) {
  const setWhen = (when) => onChange({
    ...options,
    when,
    custom: when === 'custom' && !options.custom ? localInputValue(new Date(Date.now() + 2 * 3600000)) : options.custom,
  });
  const durations = (type === 'hunt' ? HUNT_DURATIONS : DURATIONS).map((m) => ({
    value: m, label: m >= 60 ? t('{n} год', { n: m / 60 }) : t('{n} хв', { n: m }),
  }));
  if (hasCheckpoints(type)) durations.push({ value: null, label: t('Без обмеження часу') });

  return (
    <>
      <Choice
        label={t('Коли')}
        options={WHEN.map((w) => ({ value: w.value, label: t(w.label) }))}
        value={options.when}
        onChange={setWhen}
      />
      {options.when === 'custom' && (
        <div className={form.field}>
          <input
            type="datetime-local"
            aria-label={t('Дата й час старту')}
            value={options.custom}
            min={localInputValue(new Date())}
            onChange={(e) => onChange({ ...options, custom: e.target.value })}
          />
        </div>
      )}
      <FieldError>{errors.when}</FieldError>
      {type !== 'gathering' && (
        <Choice label={t('Тривалість')} options={durations} value={minutes} onChange={onMinutes} />
      )}
      <FieldError>{errors.duration}</FieldError>
      {weatherAt && <WeatherChip lat={weatherAt[0]} lng={weatherAt[1]} at={startDate(options)} />}
    </>
  );
}
