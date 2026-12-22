import { useState } from 'react';
import { createSafetyLink, reportLate } from '../../api/activities';
import { joinUrl, shareLink } from '../../lib/share';
import { t } from '../../i18n';
import styles from '../BottomSheet/BottomSheet.module.css';
import { ClockIcon, ShareIcon, ShieldIcon } from '../icons';

const LATE_OPTIONS = [5, 10, 15];

function QuickTile({ Icon, label, active, ...props }) {
  return (
    <button type="button" className={`${styles.quickTile} ${active ? styles.quickTileActive : ''}`} {...props}>
      <Icon size={20} />
      {label}
    </button>
  );
}

/** «Запізнююсь», запрошення посиланням і «де я» для близької людини */
export default function QuickActions({ activity, setActivity, me, canBeLate, busy, run, onNotice }) {
  const [choosingLate, setChoosingLate] = useState(false);

  const setLate = (minutes) => run(async () => {
    await reportLate(activity.id, minutes);
    setActivity((prev) => prev && {
      ...prev,
      participants: prev.participants.map((p) => (p.id === me.id ? { ...p, late_minutes: minutes || null } : p)),
    });
    onNotice(minutes ? t('Учасники знають, що ти запізнюєшся на {n} хв', { n: minutes }) : t('Позначку знято'));
  });

  const shareInvite = () => run(async () => {
    const result = await shareLink(joinUrl(activity.share_code), activity.title);
    if (result === 'copied') onNotice(t('Посилання скопійовано'));
  });

  const shareSafety = () => run(async () => {
    const { data } = await createSafetyLink(activity.id);
    const result = await shareLink(data.url, t('Де я зараз — Scalaris'));
    if (result === 'copied') onNotice(t('Посилання для близької людини скопійовано'));
  });

  return (
    <>
      <div className={styles.quickRow}>
        {canBeLate && (
          <QuickTile
            Icon={ClockIcon}
            label={me?.late_minutes ? t('Запізнююсь {n} хв', { n: me.late_minutes }) : t('Запізнююсь')}
            active={Boolean(me?.late_minutes)}
            onClick={() => setChoosingLate((v) => !v)}
            disabled={busy}
            aria-expanded={choosingLate}
          />
        )}
        {activity.share_code && (
          <QuickTile Icon={ShareIcon} label={t('Запросити')} onClick={shareInvite} disabled={busy} />
        )}
        <QuickTile Icon={ShieldIcon} label={t('Близьким')} title={t('Де я — близькій людині')} onClick={shareSafety} disabled={busy} />
      </div>
      {choosingLate && (
        <div className={styles.lateRow}>
          {LATE_OPTIONS.map((m) => {
            const active = me?.late_minutes === m;
            return (
              <button
                key={m}
                type="button"
                className={`${styles.quickChip} ${active ? styles.quickChipActive : ''}`}
                onClick={() => { setChoosingLate(false); setLate(active ? 0 : m); }}
                disabled={busy}
                aria-pressed={active}
              >
                {t('{n} хв', { n: m })}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
