import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import useDialog from '../../hooks/useDialog';
import { shareImage } from '../../lib/storyImage';
import { t } from '../../i18n';
import styles from './Results.module.css';

/** Готова картинка: подивитись і поділитися. */
export default function StoryDialog({ blob, onClose }) {
  const ref = useDialog(onClose);
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const canShare = Boolean(navigator.canShare?.({ files: [new File([blob], 'scalaris.png', { type: blob.type })] }));

  return createPortal(
    <div className={styles.storyOverlay} onClick={onClose}>
      <div
        ref={ref}
        className={styles.story}
        role="dialog"
        aria-modal="true"
        aria-label={t('Картинка для сторіс')}
        onClick={(e) => e.stopPropagation()}
      >
        <img src={url} alt={t('Картинка для сторіс')} className={styles.storyImage} />
        <div className={styles.storyActions}>
          <button type="button" className={styles.storyClose} onClick={onClose}>{t('Закрити')}</button>
          <button type="button" className={styles.storyShare} onClick={() => shareImage(blob, 'scalaris.png')}>
            {canShare ? t('Поділитися') : t('Завантажити')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
