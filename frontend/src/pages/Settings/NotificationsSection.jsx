import { useEffect, useState } from 'react';
import { disablePush, enablePush, getPushState } from '../../lib/push';
import { t } from '../../i18n';
import { Row, Section, Switch } from './controls';

const PUSH_ON_HINT = 'Запрошення й запити в друзі прийдуть, навіть коли застосунок закрито.';
const PUSH_HINTS = {
  loading: 'Перевіряємо…',
  unsupported: 'Цей браузер не підтримує push. На iPhone — додай Scalaris на початковий екран.',
  unconfigured: 'Push ще не налаштовано на сервері.',
  denied: 'Заблоковано в налаштуваннях браузера.',
  on: PUSH_ON_HINT,
  off: PUSH_ON_HINT,
};

export default function NotificationsSection({ user, saving, patch, onNotice, onError }) {
  const [pushState, setPushState] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    getPushState().then((state) => { if (!cancelled) setPushState(state); });
    return () => { cancelled = true; };
  }, []);

  const togglePush = async (on) => {
    try {
      if (on) await enablePush();
      else await disablePush();
      setPushState(on ? 'on' : 'off');
      onNotice(on ? t('Сповіщення увімкнено') : t('Сповіщення вимкнено'));
    } catch (err) {
      setPushState(await getPushState());
      onError(err?.message === 'denied'
        ? t('Браузер заборонив сповіщення. Дозволь їх у налаштуваннях сайту.')
        : t('Не вдалося змінити сповіщення.'));
    }
  };

  return (
    <Section id="s-push" title={t('Сповіщення')}>
      <Row title={t('Push-сповіщення на цьому пристрої')} hint={t(PUSH_HINTS[pushState])}>
        <Switch
          checked={pushState === 'on'}
          onChange={togglePush}
          label={t('Push-сповіщення на цьому пристрої')}
          disabled={!['on', 'off'].includes(pushState)}
        />
      </Row>
      <Row
        title={t('Друзі в русі')}
        hint={t('Повідомляти, коли друг поруч починає активність, — щоб приєднатися.')}
      >
        <Switch
          checked={user?.notify_friends_nearby ?? false}
          onChange={(v) => patch({ notify_friends_nearby: v })}
          label={t('Друзі в русі')}
          disabled={saving}
        />
      </Row>
    </Section>
  );
}
