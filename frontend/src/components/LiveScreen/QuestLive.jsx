import { questRanking } from '../../lib/participants';
import { formatDistance } from '../../utils/activity';
import { t } from '../../i18n';
import Avatar from '../Avatar/Avatar';
import styles from './LiveScreen.module.css';

const VISIBLE = 3;

/** Скільки до того, хто попереду, або наскільки попереду я */
function gapText(ranking, index) {
  const km = (p) => p?.distance_km || 0;
  if (ranking.length < 2) return t('Рухайся — кожен метр рахується.');
  if (index === 0) {
    const lead = km(ranking[0]) - km(ranking[1]);
    return lead > 0 ? t('Ти попереду на {d}', { d: formatDistance(lead) }) : t('Рухайся — кожен метр рахується.');
  }
  return t('До {name} — {d}', {
    name: ranking[index - 1].username, d: formatDistance(km(ranking[index - 1]) - km(ranking[index])),
  });
}

/** Квест: мої кілометри великими цифрами, місце і найближчі суперники. */
export default function QuestLive({ activity, me }) {
  const ranking = questRanking(activity.participants);
  const index = ranking.findIndex((p) => p.id === me?.id);
  const place = index + 1;

  return (
    <div className={styles.body}>
      <div className={styles.center}>
        <p className={styles.huge}>{(me?.distance_km || 0).toFixed(2)}</p>
        <p className={styles.unit}>{t('км')}</p>
        {index >= 0 && <p className={styles.sub}>{gapText(ranking, index)}</p>}
        {me?.suspicious && <p className={styles.hint}>{t('Рухався(лась) надто швидко — схоже на транспорт')}</p>}
      </div>

      <ol className={styles.board} aria-label={t('Таблиця лідерів')}>
        {ranking.map((p, i) => ({ p, place: i + 1 }))
          // трійка лідерів, а якщо мене в ній немає — я замість третього
          .filter(({ p, place: n }) => (place > VISIBLE ? n < VISIBLE || p.id === me?.id : n <= VISIBLE))
          .map(({ p, place: n }) => (
            <li key={p.id} className={p.id === me?.id ? styles.boardMe : styles.boardRow}>
              <span className={styles.boardPlace}>{n}</span>
              <Avatar person={p} img={styles.boardAvatar} fallback={styles.boardAvatar} />
              <span className={styles.boardName}>{p.id === me?.id ? t('Ти') : p.username}</span>
              <span className={styles.boardKm}>{t('{n} км', { n: (p.distance_km || 0).toFixed(2) })}</span>
            </li>
          ))}
      </ol>
    </div>
  );
}
