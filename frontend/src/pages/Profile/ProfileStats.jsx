import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { nearestGoal } from '../../lib/badges';
import { plural, t } from '../../i18n';
import BadgeArt from './BadgeArt';
import styles from './ProfileStats.module.css';

// що порадити, щоб дійти до цілі
const GOAL_HINT = {
  first_gathering: 'Приєднайся до збору поруч або поклич когось — і дійди до точки.',
  first_cross: 'Постав кілька чекпоінтів біля дому й пробіжи їх по черзі.',
  quest_10km: 'Кожен квест додає кілометри.',
  quest_win: 'Пройди у квесті більше за інших.',
  early_bird: 'Почни будь-яку активність до 8:00.',
  host_5: 'Збирай людей — рахується кожна завершена активність.',
  streak_4: 'Виходь хоча б раз на тиждень.',
  social_5: 'Після активності можна додати людей у друзі.',
  kudos_10: 'Подяки дають інші учасники на екрані результатів.',
};
const UPCOMING_VISIBLE = 3;

const progressText = (b) => `${Math.floor(b.progress * 10) / 10}/${b.target}`;

function Goal({ badge }) {
  const percent = Math.round((badge.progress / badge.target) * 100);
  return (
    <section className={styles.goal} aria-label={t('Найближча ціль')}>
      <BadgeArt id={badge.id} earned size={88} />
      <div className={styles.goalText}>
        <p className={styles.goalKicker}>{t('Найближча ціль')}</p>
        <h2 className={styles.goalTitle}>{t(badge.title)}</h2>
        <p className={styles.goalHint}>{t(GOAL_HINT[badge.id] || badge.description)}</p>
      </div>
      {badge.target > 1 && (
        <div className={styles.goalProgress}>
          <div className={styles.bar} role="progressbar" aria-label={t(badge.title)} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <span className={styles.goalCount}>{progressText(badge)}</span>
        </div>
      )}
      <Link to="/home" className={styles.goalAction}>{t('До карти')}</Link>
    </section>
  );
}

function Level({ stats }) {
  const span = stats.level_to - stats.level_from;
  const progress = span > 0 ? Math.round(((stats.xp - stats.level_from) / span) * 100) : 100;
  return (
    <div className={styles.level}>
      <div className={styles.levelHead}>
        <span className={styles.levelBadge}>{t('Рівень {n}', { n: stats.level })}</span>
        <span className={styles.levelXp}>{t('{xp} / {to} досвіду', { xp: stats.xp, to: stats.level_to })}</span>
      </div>
      <div className={styles.bar} role="progressbar" aria-label={t('Рівень {n}', { n: stats.level })} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progress}%` }} />
      </div>
      {stats.streak_weeks > 0 && (
        <p className={styles.streak}>
          {t('{n} {weeks} поспіль у русі', {
            n: stats.streak_weeks,
            weeks: plural(stats.streak_weeks, ['тиждень', 'тижні', 'тижнів']),
          })}
        </p>
      )}
    </div>
  );
}

function Badges({ badges, goalId }) {
  const [showAll, setShowAll] = useState(false);
  const earned = badges.filter((b) => b.earned);
  const upcoming = badges.filter((b) => !b.earned && b.id !== goalId);
  const shown = showAll ? upcoming : upcoming.slice(0, UPCOMING_VISIBLE);

  return (
    <section className={styles.badges} aria-label={t('Досягнення')}>
      {earned.length > 0 && (
        <>
          <h2 className={styles.badgesTitle}>{t('Досягнення')} <span>{earned.length}/{badges.length}</span></h2>
          <ul className={styles.badgeGrid}>
            {earned.map((b) => (
              <li key={b.id} className={styles.badge}>
                <BadgeArt id={b.id} earned />
                <span className={styles.badgeName}>{t(b.title)}</span>
                <span className={styles.badgeDesc}>{t(b.description)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <h2 className={styles.badgesTitle}>{t('Попереду')}</h2>
          <ul className={styles.badgeGrid}>
            {shown.map((b) => (
              <li key={b.id} className={styles.badge}>
                <BadgeArt id={b.id} />
                <span className={styles.badgeName}>{t(b.title)}</span>
                <span className={styles.badgeDesc}>{t(b.description)}</span>
                {b.progress > 0 && b.target > 1 && <span className={styles.badgeCount}>{progressText(b)}</span>}
              </li>
            ))}
          </ul>
          {!showAll && upcoming.length > UPCOMING_VISIBLE && (
            <button type="button" className={styles.showAll} onClick={() => setShowAll(true)}>
              {t('Показати всі')}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Ціль, рівень, числа й досягнення. Новачкові нулів не показуємо — лише ціль. */
export default function ProfileStats({ userId, isOwn }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api.get(`/users/${userId}/stats/`)
      .then(({ data }) => { if (!cancelled) setStats(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [userId]);

  if (!stats) return null;

  const items = [
    { value: stats.activities_finished, label: plural(stats.activities_finished, ['активність', 'активності', 'активностей']) },
    { value: stats.quest_km, label: t('км у квестах') },
    { value: stats.crosses_finished, label: plural(stats.crosses_finished, ['крос пройдено', 'кроси пройдено', 'кросів пройдено']) },
    { value: stats.quest_wins, label: plural(stats.quest_wins, ['перемога', 'перемоги', 'перемог']) },
  ].filter((item) => item.value > 0);

  const goal = isOwn ? nearestGoal(stats.badges) : null;

  return (
    <>
      {goal && <Goal badge={goal} />}
      {stats.xp > 0 && <Level stats={stats} />}
      {items.length > 0 && (
        <dl className={styles.stats}>
          {items.map((item) => (
            <div key={item.label} className={styles.item}>
              <dt className={styles.label}>{item.label}</dt>
              <dd className={styles.value}>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(isOwn || stats.badges.some((b) => b.earned)) && (
        <Badges badges={isOwn ? stats.badges : stats.badges.filter((b) => b.earned)} goalId={goal?.id} />
      )}
    </>
  );
}
