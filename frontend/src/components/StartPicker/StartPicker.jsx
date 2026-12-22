import { ACTIVITIES } from '../../lib/activities';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import styles from './StartPicker.module.css';

/** Після «Почати»: чотири великі плитки під великим пальцем. */
export default function StartPicker({ onPick }) {
  return (
    <div className={styles.grid}>
      {ACTIVITIES.map((a) => (
        <button
          key={a.id}
          type="button"
          className={styles.tile}
          style={{ '--tone': `var(--pin-${a.id})` }}
          onClick={() => onPick(a.id)}
        >
          <ActivityGlyph id={a.id} size={28} />
          <span className={styles.name}>{t(a.label)}</span>
          <span className={styles.hint}>{t(a.hint)}</span>
        </button>
      ))}
    </div>
  );
}
