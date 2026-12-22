import { useState } from 'react';
import { createPortal } from 'react-dom';
import useDialog from '../../hooks/useDialog';
import { t } from '../../i18n';
import styles from './Onboarding.module.css';

import { ONBOARDING_KEY } from '../../lib/onboarding';

const ACTIVITIES = [
  { id: 'gathering', title: 'Зустрітися', text: 'Кава, прогулянка, м’яч чи настілки. Обери справжнє місце на карті й поклич людей.' },
  { id: 'hunt', title: 'Полювання', text: 'Кілька місць поруч, будь-який порядок. Хто перший обійшов усі — переміг.' },
  { id: 'cross', title: 'Крос', text: 'Маршрут із чекпоінтів. Проходь їх по черзі, поки не скінчився час.' },
  { id: 'quest', title: 'Квест', text: 'Хто пройде найбільше кілометрів за відведений час — той переміг.' },
];

/** Перший запуск: що таке Scalaris, чим зайнятися й приватність. */
export default function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const finish = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // покажемо ще раз наступного разу — не страшно
    }
    onDone();
  };
  const ref = useDialog(finish);

  const steps = [
    (
      <>
        <span className={styles.dot} aria-hidden="true" />
        <h2 className={styles.title}>{t('Вітаємо в Scalaris')}</h2>
        <p className={styles.text}>
          {t('Карта показує людей поруч, які зараз теж хочуть рухатися. Запрошуй їх — або приєднуйся до них.')}
        </p>
      </>
    ),
    (
      <>
        <h2 className={styles.title}>{t('Чим зайнятися')}</h2>
        <ul className={styles.list}>
          {ACTIVITIES.map((a) => (
            <li key={a.id} className={styles.item} style={{ '--tone': `var(--tone-${a.id})` }}>
              <span className={styles.itemTitle}>{t(a.title)}</span>
              <span className={styles.itemText}>{t(a.text)}</span>
            </li>
          ))}
        </ul>
      </>
    ),
    (
      <>
        <h2 className={styles.title}>{t('Ти керуєш видимістю')}</h2>
        <p className={styles.text}>
          {t('Незнайомці бачать тебе приблизно, в межах ~200 м, а телефон — лише друзі. У меню карти можна зникнути зовсім, а в налаштуваннях — сховатися на кілька годин.')}
        </p>
      </>
    ),
  ];

  const last = step === steps.length - 1;

  return createPortal(
    <div className={styles.overlay}>
      <div ref={ref} className={styles.card} role="dialog" aria-modal="true" aria-label={t('Знайомство зі Scalaris')}>
        <div className={styles.body} key={step}>{steps[step]}</div>

        <div className={styles.dots} aria-hidden="true">
          {steps.map((_, i) => <span key={i} className={i === step ? styles.dotActive : styles.dotIdle} />)}
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.skip} onClick={finish}>{t('Пропустити')}</button>
          <button type="button" className={styles.next} onClick={() => (last ? finish() : setStep(step + 1))}>
            {last ? t('Поїхали') : t('Далі')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
