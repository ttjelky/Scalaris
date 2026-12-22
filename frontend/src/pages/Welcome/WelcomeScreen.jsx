import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import logo from '../../assets/scalaris-logo.svg';
import useDocumentBackground from '../../hooks/useDocumentBackground';
import useSlideshow from '../../hooks/useSlideshow';
import styles from './WelcomeScreen.module.css';

import slide1 from '../../assets/Welcome/street-1.webp';
import slide2 from '../../assets/Welcome/street-2.webp';
import slide3 from '../../assets/Welcome/street-3.webp';
import slide4 from '../../assets/Welcome/street-4.webp';

import { t } from '../../i18n';
const DEFAULT_SLIDES = [slide1, slide2, slide3, slide4];

// Що можна робити в Scalaris — пастельні пігулки тих самих тонів, що й на карті
const ACTIVITIES = [
  { id: 'gathering', label: t('Зустрітися') },
  { id: 'hunt', label: t('Полювання') },
  { id: 'cross', label: t('Крос') },
  { id: 'quest', label: t('Квест') },
];

export default function WelcomeScreen({ images, backgroundImage }) {
  useDocumentBackground('#0b0b0c');
  const slides = images ?? (backgroundImage ? [backgroundImage] : DEFAULT_SLIDES);

  const reduceMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const activeIndex = useSlideshow(slides.length, {
    intervalMs: 5000,
    enabled: !reduceMotion,
  });

  return (
    <div className={styles.screen}>
      <div className={styles.slideshow} aria-hidden="true">
        {slides.map((src, i) => (
          <div
            key={src}
            className={styles.slide}
            style={{ backgroundImage: `url(${src})`, opacity: i === activeIndex ? 1 : 0 }}
          />
        ))}
      </div>

      <div className={styles.overlay} />

      <header className={styles.header}>
        <img src={logo} alt="Scalaris" className={styles.logo} />
        <span className={styles.meta}>{t('Вулиці · люди · рух')}</span>
      </header>

      <div className={styles.content}>
        <p className={styles.subtitle}>
          <span className={styles.hl}>{t('Час вийти на вулицю!')}</span> {t('Знаходь людей поруч і вирушай у подорож.')}
        </p>

        <ul className={styles.activities} aria-label={t('Що можна робити')}>
          {ACTIVITIES.map((a) => (
            <li key={a.id} className={styles.activity} style={{ '--tone': `var(--tone-${a.id})` }}>
              {a.label}
            </li>
          ))}
        </ul>

        <div className={styles.actions}>
          <Link to="/register" className={`${styles.button} ${styles.primary}`}>
            {t('Реєстрація')}
          </Link>
          <Link to="/login" className={`${styles.button} ${styles.secondary}`}>
            {t('Вхід')}
          </Link>
        </div>
      </div>

      <h1 className={styles.title}>
        <span className={styles.titleWord}>Scalaris</span>
      </h1>
    </div>
  );
}
