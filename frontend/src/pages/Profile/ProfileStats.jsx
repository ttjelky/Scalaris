import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { plural, t } from '../../i18n';
import styles from './ProfileStats.module.css';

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

  return (
    <dl className={styles.stats}>
      {items.map((item) => (
        <div key={item.label} className={styles.item}>
          <dt className={styles.label}>{item.label}</dt>
          <dd className={styles.value}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
