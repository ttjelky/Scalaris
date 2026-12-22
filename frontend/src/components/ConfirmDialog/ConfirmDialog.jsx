import { useId } from 'react';
import { createPortal } from 'react-dom';
import useDialog from '../../hooks/useDialog';
import { t } from '../../i18n';
import styles from './ConfirmDialog.module.css';

// Малюється поверх усього (портал у body), тож його можна викликати з будь-якого компонента.
// tone: 'danger' (за замовчуванням) — небезпечна дія; 'primary' — звичайна (скарга)
export default function ConfirmDialog({ title, text, confirmLabel, loadingLabel, loading, onConfirm, onCancel, children, tone = 'danger' }) {
  const titleId = useId();
  const textId = useId();
  const ref = useDialog(loading ? undefined : onCancel);

  return createPortal(
    <div className={styles.modalOverlay} onClick={() => !loading && onCancel()}>
      <div
        ref={ref}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className={styles.modalTitle}>{title}</h2>
        <p id={textId} className={styles.modalText}>{text}</p>
        {children}
        <div className={styles.modalActions}>
          <button className={styles.cancelButton} onClick={onCancel} type="button" disabled={loading}>
            {t('Скасувати')}
          </button>
          <button className={tone === 'primary' ? styles.confirmPrimary : styles.confirmButton} onClick={onConfirm} type="button" disabled={loading}>
            {loading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
