import { t } from '../../i18n';
import form from '../../styles/sheetForm.module.css';
import FieldError from '../ActivityForms/FieldError';
import styles from './CreateFlow.module.css';

/** Ігрова зона: назва обов'язкова, решта — за бажанням. */
export default function AboutZoneStep({ value, onChange, errors }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <>
      <div className={form.field}>
        <label htmlFor="zone-title">{t('Назва зони')}</label>
        <input
          id="zone-title"
          type="text"
          maxLength={120}
          value={value.title}
          placeholder={t('Напр. Баскетбольне поле')}
          onChange={(e) => set({ title: e.target.value })}
        />
        <FieldError>{errors.title}</FieldError>
      </div>
      <div className={form.field}>
        <label htmlFor="zone-schedule">{t('Коли тут грають')}</label>
        <input
          id="zone-schedule"
          type="text"
          maxLength={120}
          value={value.schedule}
          placeholder={t('Напр. щовечора о 19:00')}
          onChange={(e) => set({ schedule: e.target.value })}
        />
      </div>
      <details className={styles.more} open={errors.description ? true : undefined}>
        <summary>{t('Додатково')}</summary>
        <div className={styles.moreBody}>
          <div className={form.field}>
            <label htmlFor="zone-description">{t('Опис')}</label>
            <textarea
              id="zone-description"
              rows={2}
              maxLength={1000}
              className={form.textarea}
              value={value.description}
              placeholder={t('Що тут відбувається?')}
              onChange={(e) => set({ description: e.target.value })}
            />
            <FieldError>{errors.description}</FieldError>
          </div>
          <div className={form.field}>
            <span className={styles.label}>{t('Кому видно')}</span>
            <div className={form.filterToggle}>
              {[[false, 'Для всіх'], [true, 'Тільки друзі']].map(([only, label]) => (
                <button
                  key={label}
                  type="button"
                  className={`${form.filterBtn} ${value.friendsOnly === only ? form.filterBtnActive : ''}`}
                  onClick={() => set({ friendsOnly: only })}
                  aria-pressed={value.friendsOnly === only}
                >
                  {t(label)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>
    </>
  );
}
