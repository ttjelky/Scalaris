import styles from './ProfileEditForm.module.css';

import { t } from '../../i18n';
export default function ProfileEditForm({ editor: { draft, change, error, saving, save, close } }) {
  return (
    <div className={styles.editForm}>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <label className={styles.field}>
        <span className={styles.label}>{t('Про себе')}</span>
        <textarea
          className={styles.textarea}
          value={draft.bio}
          onChange={(e) => change({ bio: e.target.value })}
          maxLength={280}
          rows={4}
          placeholder={t('Розкажи щось про себе…')}
        />
        <span className={styles.charCount}>{draft.bio.length}/280</span>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('Номер телефону')}</span>
        <input
          type="tel"
          className={styles.textInput}
          value={draft.phone}
          onChange={(e) => change({ phone: e.target.value })}
          placeholder="+380 xx xxx xx xx"
          autoComplete="tel"
        />
        <span className={styles.fieldHint}>{t('Хто його бачить — у Налаштуваннях → Приватність.')}</span>
      </label>

      <div className={styles.editActions}>
        <button className={styles.cancelButton} onClick={close} type="button" disabled={saving}>
          {t('Скасувати')}
        </button>
        <button className={styles.saveButton} onClick={save} type="button" disabled={saving}>
          {saving ? t('Зберігаємо…') : t('Зберегти')}
        </button>
      </div>
    </div>
  );
}
