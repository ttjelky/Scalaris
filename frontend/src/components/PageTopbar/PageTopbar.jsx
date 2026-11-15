import { Link } from 'react-router-dom';
import Navbar from '../NavBar/Navbar';
import styles from './PageTopbar.module.css';

import { t } from '../../i18n';
// Верх сторінок поза картою (профіль, сповіщення, заблоковані):
// скляна пігулка «← Карта» ліворуч і меню праворуч — ті самі острівці, що на головній.
export default function PageTopbar() {
  return (
    <header className={styles.topbar}>
      <Link to="/home" className={styles.back}>
        <span className={styles.backArrow} aria-hidden="true">←</span>
        {t('Карта')}
      </Link>
      <Navbar />
    </header>
  );
}
