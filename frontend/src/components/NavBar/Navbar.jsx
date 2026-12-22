import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import useNotifications from '../../hooks/useNotifications';
import { setMotion, setTheme, usePreferences } from '../../lib/preferences';
import {
  BellIcon, GearIcon, HistoryIcon, HomeIcon, LockIcon, LogoutIcon, MoonIcon, MotionIcon, TrophyIcon, UserIcon,
} from '../icons';
import LogoutDialog from '../LogoutDialog/LogoutDialog';
import { t } from '../../i18n';
import styles from './Navbar.module.css';

const ITEMS = [
  { key: 'home', to: '/home', label: 'Головна', Icon: HomeIcon },
  { key: 'profile', to: '/profile', label: 'Профіль', Icon: UserIcon },
  { key: 'notifications', to: '/notifications', label: 'Сповіщення', Icon: BellIcon },
  { key: 'history', to: '/history', label: 'Історія', Icon: HistoryIcon },
  { key: 'leaderboard', to: '/leaderboard', label: 'Рейтинг тижня', Icon: TrophyIcon },
  { key: 'settings', to: '/settings', label: 'Налаштування', Icon: GearIcon },
  { key: 'blocked', to: '/blocked-users', label: 'Заблоковані користувачі', Icon: LockIcon },
];

export default function Navbar({ onMenuToggle }) {
  const [open, setOpen] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const rootRef = useRef(null);
  const location = useLocation();
  const { isAuthenticated, loading } = useAuth();
  const { notifCount } = useNotifications(isAuthenticated && !loading);
  const { resolvedTheme, motion } = usePreferences();
  const isDark = resolvedTheme === 'dark';
  const isReducedMotion = motion === 'reduced';

  const close = () => setOpen(false);

  useEffect(() => {
    close();
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) close();
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        type="button"
        className={`${styles.burger} ${open ? styles.burgerOpen : ''}`}
        aria-label={open ? t('Закрити меню') : t('Відкрити меню')}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) onMenuToggle?.(true);
        }}
      >
        <span className={styles.burgerLine} />
        <span className={styles.burgerLine} />
        <span className={styles.burgerLine} />
        {notifCount > 0 && <span className={styles.burgerBadge}>{notifCount}</span>}
      </button>

      <nav className={`${styles.menu} ${open ? styles.menuOpen : ''}`} aria-hidden={!open}>
        <ul className={styles.list}>
          {ITEMS.map((item, i) => {
            const isActive = item.to && location.pathname === item.to;
            const showBadge = item.key === 'notifications' && notifCount > 0;
            const content = (
              <>
                <span className={styles.itemIcon}><item.Icon /></span>
                <span className={styles.itemLabel}>{t(item.label)}</span>
                {showBadge && <span className={styles.notifBadge}>{notifCount}</span>}
              </>
            );

            return (
              <li key={item.key} className={styles.item} style={{ transitionDelay: open ? `${i * 40}ms` : '0ms' }}>
                <Link to={item.to} className={`${styles.itemLink} ${isActive ? styles.itemActive : ''}`}>
                  {content}
                </Link>
              </li>
            );
          })}

          <li className={styles.divider} aria-hidden="true" />

          <li className={styles.item} style={{ transitionDelay: open ? `${ITEMS.length * 40}ms` : '0ms' }}>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              className={styles.itemLink}
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
            >
              <span className={styles.itemIcon}><MoonIcon /></span>
              <span className={styles.itemLabel}>{t('Темна тема')}</span>
              <span className={styles.switch} aria-hidden="true" />
            </button>
          </li>

          <li className={styles.item} style={{ transitionDelay: open ? `${(ITEMS.length + 1) * 40}ms` : '0ms' }}>
            <button
              type="button"
              role="switch"
              aria-checked={isReducedMotion}
              className={styles.itemLink}
              onClick={() => setMotion(isReducedMotion ? 'system' : 'reduced')}
            >
              <span className={styles.itemIcon}><MotionIcon /></span>
              <span className={styles.itemLabel}>{t('Менше анімації')}</span>
              <span className={styles.switch} aria-hidden="true" />
            </button>
          </li>

          <li className={styles.divider} aria-hidden="true" />

          <li className={styles.item} style={{ transitionDelay: open ? `${(ITEMS.length + 2) * 30}ms` : '0ms' }}>
            <button type="button" className={`${styles.itemLink} ${styles.itemLogout}`} onClick={() => setConfirmingLogout(true)}>
              <span className={styles.itemIcon}><LogoutIcon /></span>
              <span className={styles.itemLabel}>{t('Вийти')}</span>
            </button>
          </li>
        </ul>
      </nav>

      {confirmingLogout && <LogoutDialog onClose={() => { setConfirmingLogout(false); close(); }} />}
    </div>
  );
}
