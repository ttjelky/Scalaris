import { CATEGORY_LABEL } from '../../lib/activityGlyphs';
import { t } from '../../i18n';
import form from '../../styles/sheetForm.module.css';
import ParticipantPicker from '../ActivityForms/ParticipantPicker';
import FieldError from '../ActivityForms/FieldError';
import styles from './CreateFlow.module.css';

/** «Хто»: відкрита для всіх або за запрошенням; рідкісне — під «Додатково». */
export default function WhoStep({ type, options, onChange, nearbyUsers, selected, onToggle, errors }) {
  const set = (patch) => onChange({ ...options, ...patch });

  return (
    <>
      <div className={form.filterToggle} role="group" aria-label={t('Хто може прийти')}>
        {[[false, 'За запрошенням'], [true, 'Відкрита для всіх']].map(([open, label]) => (
          <button
            key={label}
            type="button"
            className={`${form.filterBtn} ${options.isOpen === open ? form.filterBtnActive : ''}`}
            onClick={() => set({ isOpen: open })}
            aria-pressed={options.isOpen === open}
          >
            {t(label)}
          </button>
        ))}
      </div>

      <ParticipantPicker
        nearbyUsers={nearbyUsers}
        selected={selected}
        onToggle={onToggle}
        isOpen={options.isOpen}
        error={errors.participants}
      />

      <details className={styles.more} open={errors.title ? true : undefined}>
        <summary>{t('Додатково')}</summary>
        <div className={styles.moreBody}>
          <div className={form.field}>
            <label htmlFor="activity-title">{t('Назва')}</label>
            <input
              id="activity-title"
              type="text"
              maxLength={120}
              value={options.title}
              placeholder={t(CATEGORY_LABEL[type])}
              onChange={(e) => set({ title: e.target.value })}
            />
            <FieldError>{errors.title}</FieldError>
          </div>
          {type === 'gathering' && (
            <div className={form.field}>
              <label htmlFor="activity-place">{t('Де саме')}</label>
              <input
                id="activity-place"
                type="text"
                maxLength={120}
                value={options.placeName}
                placeholder={t('Напр. біля входу в парк')}
                onChange={(e) => set({ placeName: e.target.value })}
              />
            </div>
          )}
          {options.isOpen && (
            <>
              <div className={form.stepperRow}>
                <span>{t('Місць')}</span>
                <div className={form.stepper}>
                  <button
                    type="button"
                    aria-label={t('Менше місць')}
                    onClick={() => set({ maxParticipants: Math.max(1, options.maxParticipants - 1) })}
                  >−</button>
                  <span aria-live="polite">{options.maxParticipants}</span>
                  <button
                    type="button"
                    aria-label={t('Більше місць')}
                    onClick={() => set({ maxParticipants: Math.min(20, options.maxParticipants + 1) })}
                  >+</button>
                </div>
              </div>
              <label className={form.noTimeLimitToggle}>
                <input
                  type="checkbox"
                  checked={options.requiresApproval}
                  onChange={(e) => set({ requiresApproval: e.target.checked })}
                />
                {t('Я схвалюю кожного, хто хоче приєднатися')}
              </label>
            </>
          )}
        </div>
      </details>
    </>
  );
}
