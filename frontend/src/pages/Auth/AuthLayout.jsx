import { Link } from 'react-router-dom';
import logo from '../../assets/scalaris-logo.svg';
import useDocumentBackground from '../../hooks/useDocumentBackground';
import styles from './AuthLayout.module.css';

import { t } from '../../i18n';
// Вхід, реєстрація, відновлення пароля: сірий фон з пастельними плямами,
// по центру — біла картка. Доріжка між заголовком і формою «біжить»,
// поки триває запит (pending).
export default function AuthLayout({ eyebrow, title, subtitle, children, footer, pending }) {
  useDocumentBackground('var(--bg)');

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <div className={styles.topBar}>
        <Link to="/" className={styles.back}>
          <span className={styles.backArrow} aria-hidden="true">←</span>
          {t('Повернутися')}
        </Link>
        <img src={logo} alt="Scalaris" className={styles.logo} />
      </div>

      <main className={styles.card}>
        <div className={styles.header}>
          <span className={styles.eyebrow}>{eyebrow}</span>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>

        <div className={`lane ${styles.lane} ${pending ? '' : 'lane--idle'}`} aria-hidden="true">
          <span className="lane__dot" />
        </div>

        <div className={styles.body}>{children}</div>
      </main>

      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}
