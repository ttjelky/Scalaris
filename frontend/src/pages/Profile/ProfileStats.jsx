import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { plural, t } from '../../i18n';
import styles from './ProfileStats.module.css';

const BADGE_ICONS = {
  first_gathering: '📍',
  first_cross: '🏁',
  quest_10km: '🥾',
  quest_win: '🏆',
  early_bird: '🌅',
  host_5: '🎯',
  streak_4: '🔥',
  social_5: '🤝',
  kudos_10: '👏',
};

/** Велике число + дрібний підпис — скільки людина виходила й чого досягла. */
export default function ProfileStats({ userId }) {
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
  ];

  const progress = stats.level_to > stats.level_from
    ? Math.round(((stats.xp - stats.level_from) / (stats.level_to - stats.level_from)) * 100)
    : 100;

  return (
    <>
    <div className={styles.level}>
      <div className={styles.levelHead}>
        <span className={styles.levelBadge}>{t('Рівень {n}', { n: stats.level })}</span>
        <span className={styles.levelXp}>{t('{xp} / {to} досвіду', { xp: stats.xp, to: stats.level_to })}</span>
      </div>
      <div className={styles.bar} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progress}%` }} />
      </div>
      {stats.streak_weeks > 0 && (
        <p className={styles.streak}>
          🔥 {t('{n} {weeks} поспіль у русі', {
            n: stats.streak_weeks,
            weeks: plural(stats.streak_weeks, ['тиждень', 'тижні', 'тижнів']),
          })}
        </p>
      )}
    </div>

    <dl className={styles.stats}>
      {items.map((item) => (
        <div key={item.label} className={styles.item}>
          <dt className={styles.label}>{item.label}</dt>
          <dd className={styles.value}>{item.value}</dd>
        </div>
      ))}
    </dl>

    <section className={styles.badges} aria-label={t('Досягнення')}>
      <h2 className={styles.badgesTitle}>
        {t('Досягнення')} <span>{stats.badges.filter((b) => b.earned).length}/{stats.badges.length}</span>
      </h2>
      <ul className={styles.badgeGrid}>
        {stats.badges.map((b) => (
          <li key={b.id} className={`${styles.badge} ${b.earned ? styles.earned : ''}`} title={t(b.description)}>
            <span className={styles.badgeIcon} aria-hidden="true">{BADGE_ICONS[b.id] || '★'}</span>
            <span className={styles.badgeName}>{t(b.title)}</span>
            <span className={styles.badgeDesc}>{t(b.description)}</span>
          </li>
        ))}
      </ul>
    </section>
    </>
  );
}
