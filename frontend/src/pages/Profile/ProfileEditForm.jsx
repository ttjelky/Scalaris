import styles from './ProfileEditForm.module.css';

import { t } from '../../i18n';
export default function ProfileEditForm({
  bioDraft,
  setBioDraft,
  phoneDraft,
  setPhoneDraft,
  saveError,
  saving,
  onSave,
  onCancel,
}) {
  return (
    <div className={styles.editForm}>
      {saveError && (
        <p className={styles.formError} role="alert">
          {saveError}
        </p>
      )}
      <label className={styles.field}>
        <span className={styles.label}>{t('Про себе')}</span>
        <textarea
          className={styles.textarea}
          value={bioDraft}
          onChange={(e) => setBioDraft(e.target.value)}
          maxLength={280}
          rows={4}
          placeholder={t('Розкажи щось про себе…')}
        />
        <span className={styles.charCount}>{bioDraft.length}/280</span>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('Номер телефону')}</span>
        <input
          type="tel"
          className={styles.textInput}
          value={phoneDraft}
          onChange={(e) => setPhoneDraft(e.target.value)}
          placeholder="+380 xx xxx xx xx"
          autoComplete="tel"
        />
        <span className={styles.fieldHint}>{t('Хто його бачить — у Налаштуваннях → Приватність.')}</span>
      </label>

      <div className={styles.editActions}>
        <button className={styles.cancelButton} onClick={onCancel} type="button" disabled={saving}>
          {t('Скасувати')}
        </button>
        <button className={styles.saveButton} onClick={onSave} type="button" disabled={saving}>
          {saving ? t('Зберігаємо…') : t('Зберегти')}
        </button>
      </div>
    </div>
  );
}
