import { Link } from 'react-router-dom';
import Avatar from '../Avatar/Avatar';
import Navbar from '../NavBar/Navbar';
import MapButtons from './MapButtons';
import styles from './TopBar.module.css';

/** Верх головної. mapButtons — пропси для MapButtons, спільні для обох панелей. */
export default function TopBar({ user, onMenuToggle, mapButtons }) {
  return (
    <>
      <header className={styles.topbar}>
        <Navbar onMenuToggle={onMenuToggle} />
        <Link to="/profile" className={styles.greetingBlock}>
          <Avatar person={user} img={styles.greetingAvatar} fallback={styles.greetingAvatarFallback} />
          <span className={styles.greeting}>{user?.username}</span>
        </Link>
        <MapButtons {...mapButtons} />
      </header>

      <div className={styles.rightSidebar}>
        <Navbar onMenuToggle={onMenuToggle} />
        <MapButtons tipSide="left" {...mapButtons} />
      </div>
    </>
  );
}
