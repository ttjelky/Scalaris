import { Link } from 'react-router-dom';
import { locale, t } from '../../i18n';
import { Row, Section, Segmented, Switch } from './controls';
import styles from './Settings.module.css';

const formatUntil = (date) => date.toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** Скільки людину не буде видно: години або 'morning' — до восьмої ранку */
function hideUntil(period) {
  const until = new Date();
  if (period === 'morning') {
    until.setDate(until.getDate() + (until.getHours() >= 8 ? 1 : 0));
    until.setHours(8, 0, 0, 0);
  } else {
    until.setHours(until.getHours() + period);
  }
  return until;
}

export default function PrivacySection({ user, saving, patch }) {
  const hiddenUntil = user?.hidden_until ? new Date(user.hidden_until) : null;
  const isHiddenNow = hiddenUntil && hiddenUntil > new Date();

  const hideFor = (period) => {
    const until = hideUntil(period);
    patch({ hidden_until: until.toISOString() }, t('Тебе не видно на карті до {time}', { time: formatUntil(until) }));
  };

  return (
    <Section id="s-privacy" title={t('Приватність')}>
      <Row title={t('Показувати мене на карті')} hint={t('Вимкни — і ніхто не побачить, де ти.')}>
        <Switch
          checked={user?.is_visible_on_map ?? true}
          onChange={(v) => patch({ is_visible_on_map: v })}
          label={t('Показувати мене на карті')}
          disabled={saving}
        />
      </Row>

      <Row
        title={t('Сховатися на час')}
        hint={isHiddenNow
          ? t('Тебе не видно до {time}', { time: formatUntil(hiddenUntil) })
          : t('Тимчасова невидимість — потім знову з’явишся сам(а).')}
      >
        <div className={styles.chips}>
          {isHiddenNow ? (
            <button type="button" className={styles.chip} onClick={() => patch({ hidden_until: null }, t('Тебе знову видно'))}>
              {t('З’явитися')}
            </button>
          ) : (
            <>
              <button type="button" className={styles.chip} onClick={() => hideFor(1)}>{t('1 год')}</button>
              <button type="button" className={styles.chip} onClick={() => hideFor(3)}>{t('3 год')}</button>
              <button type="button" className={styles.chip} onClick={() => hideFor('morning')}>{t('До ранку')}</button>
            </>
          )}
        </div>
      </Row>

      <Row title={t('Хто бачить мій телефон')}>
        <Segmented
          label={t('Хто бачить мій телефон')}
          value={user?.phone_visibility || 'friends'}
          onChange={(v) => patch({ phone_visibility: v })}
          disabled={saving}
          options={[
            { value: 'everyone', label: t('Усі') },
            { value: 'friends', label: t('Друзі') },
            { value: 'nobody', label: t('Ніхто') },
          ]}
        />
      </Row>

      <Row
        title={t('Моя позиція для незнайомців')}
        hint={t('Приблизна — точка в межах ~200 м. Друзі завжди бачать точно.')}
      >
        <Segmented
          label={t('Моя позиція для незнайомців')}
          value={user?.location_precision || 'approximate'}
          onChange={(v) => patch({ location_precision: v })}
          disabled={saving}
          options={[
            { value: 'approximate', label: t('Приблизна') },
            { value: 'exact', label: t('Точна') },
          ]}
        />
      </Row>

      <Link to="/blocked-users" className={styles.linkRow}>
        {t('Заблоковані користувачі')} <span aria-hidden="true">→</span>
      </Link>
    </Section>
  );
}
