import { setMotion, setTheme, usePreferences } from '../../lib/preferences';
import { LANGUAGES, getLang, setLang, t } from '../../i18n';
import { Row, Section, Segmented, Switch } from './controls';

export default function AppearanceSection() {
  const { theme, motion } = usePreferences();

  return (
    <Section id="s-look" title={t('Вигляд')}>
      <Row title={t('Мова')}>
        <Segmented
          label={t('Мова')}
          value={getLang()}
          onChange={setLang}
          options={LANGUAGES.map((l) => ({ value: l.id, label: l.label }))}
        />
      </Row>
      <Row title={t('Тема')}>
        <Segmented
          label={t('Тема')}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: t('Як у системі') },
            { value: 'light', label: t('Світла') },
            { value: 'dark', label: t('Темна') },
          ]}
        />
      </Row>
      <Row title={t('Менше анімації')} hint={t('Вимикає рух інтерфейсу на цьому пристрої.')}>
        <Switch
          checked={motion === 'reduced'}
          onChange={(v) => setMotion(v ? 'reduced' : 'system')}
          label={t('Менше анімації')}
        />
      </Row>
    </Section>
  );
}
