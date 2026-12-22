import useCountUp from '../../hooks/useCountUp';
import { t } from '../../i18n';
import styles from './Results.module.css';

const CONFETTI = 22;
const COLORS = ['--accent', '--pin-cross', '--pin-quest', '--pin-zone', '--person-1'];

/** Крапки бренду, що розлітаються один раз — лише одразу після фінішу */
function Confetti() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {Array.from({ length: CONFETTI }, (_, i) => {
        const angle = (i / CONFETTI) * Math.PI * 2;
        const reach = 130 + (i % 4) * 46;
        return (
          <span
            key={i}
            style={{
              '--x': `${Math.round(Math.cos(angle) * reach)}px`,
              '--y': `${Math.round(Math.sin(angle) * reach * 0.8)}px`,
              '--size': `${8 + (i % 3) * 5}px`,
              background: `var(${COLORS[i % COLORS.length]})`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Мій результат великим числом і місце. */
export default function ResultHero({ headline, place, total, tone, celebrate }) {
  const value = useCountUp(headline.value);
  return (
    <section className={styles.hero} style={{ '--tone': `var(${tone})` }} aria-label={t('Твій результат')}>
      {celebrate && <Confetti />}
      <p className={styles.heroValue} aria-label={headline.format(headline.value)}>{headline.format(value)}</p>
      <p className={styles.heroCaption}>{headline.caption}</p>
      {total > 1 && <p className={styles.heroPlace}>{t('{n} місце з {total}', { n: place, total })}</p>}
    </section>
  );
}
