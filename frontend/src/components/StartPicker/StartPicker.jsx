import { MEETUPS, MOVES } from '../../lib/activities';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import { SearchIcon } from '../icons';
import styles from './StartPicker.module.css';

/** Після «Почати»: навіщо зустрітися, у що зіграти — або спершу обрати місце. */
export default function StartPicker({ onPick, onFindPlace }) {
  return (
    <div className={styles.wrap}>
      <section>
        <h3 className={styles.label}>{t('Зустрітися')}</h3>
        <div className={styles.meetups}>
          {MEETUPS.map((m) => (
            <button key={m.kind} type="button" className={styles.meetup} onClick={() => onPick('gathering', m.kind)}>
              <span className={styles.glyph}><ActivityGlyph id={m.kind || 'gathering'} size={24} /></span>
              {t(m.label)}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className={styles.label}>{t('Рухатися')}</h3>
        <div className={styles.moves}>
          {MOVES.map((m) => (
            <button
              key={m.type}
              type="button"
              className={styles.tile}
              style={{ '--tone': `var(--pin-${m.type})` }}
              onClick={() => onPick(m.type, '')}
            >
              <ActivityGlyph id={m.type} size={24} />
              <span className={styles.name}>{t(m.label)}</span>
              <span className={styles.hint}>{t(m.hint)}</span>
            </button>
          ))}
        </div>
      </section>

      <button type="button" className={styles.find} onClick={onFindPlace}>
        <SearchIcon size={18} />
        {t('Спершу обрати місце')}
      </button>
    </div>
  );
}
