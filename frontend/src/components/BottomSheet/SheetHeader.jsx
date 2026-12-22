import { formatClock } from '../../utils/activity';
import { locale, plural, t } from '../../i18n';
import PlaceBadge from '../ActivityGlyph/PlaceBadge';
import { BackIcon, CloseIcon } from '../icons';
import styles from './BottomSheet.module.css';

/** Кружечок із числом ліворуч: учасники або вільні місця */
function Count({ value, forms, label }) {
  return (
    <div className={styles.heroRowParticipants}>
      <div className={styles.heroParticipantsCircle} aria-label={label}>{value}</div>
      <span className={styles.heroRowParticipantsLabel}>{plural(value, forms)}</span>
    </div>
  );
}

const PEOPLE_FORMS = ['людина', 'людини', 'людей'];
const HAPPENING_FORMS = ['подія', 'події', 'подій'];
const PARTICIPANT_FORMS = ['учасник', 'учасники', 'учасників'];

function Title({ title, sub }) {
  return (
    <div className={styles.heroTitleBlock}>
      <h2 className={styles.heroTitle}>{title}</h2>
      {sub && <p className={styles.heroDistance}>{sub}</p>}
    </div>
  );
}

function Badge({ value, label, clock }) {
  return (
    <div className={styles.heroBadgeBlock}>
      <div className={styles.heroBadge}>
        {/* key — щоб анімація зміни числа програвалась щоразу */}
        <span
          key={clock ? 'clock' : value}
          className={`${styles.heroBadgeValue} ${clock ? styles.heroBadgeValueClock : ''}`}
        >
          {value}
        </span>
      </div>
      <span className={styles.heroBadgeLabel}>{label}</span>
    </div>
  );
}

function BackButton({ onClick, label = t('Закрити'), Icon = BackIcon }) {
  return (
    <button
      type="button"
      className={styles.sheetBackBtn}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={label}
    >
      <Icon size={18} />
    </button>
  );
}

function OngoingBadge({ activity, elapsed }) {
  if (activity.live_status === 'pending' && activity.scheduled_at) {
    const start = new Date(activity.scheduled_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    return <Badge clock value={start} label={t('старт')} />;
  }
  if (activity.duration_seconds) {
    return (
      <Badge
        clock
        value={formatClock(Math.max(0, activity.duration_seconds * 1000 - elapsed))}
        label={t('залишилось')}
      />
    );
  }
  return <Badge clock value={formatClock(elapsed)} label={t('триває')} />;
}

/** Шапка шторки залежить від того, що відкрито: форма, активність, зона чи люди поруч. */
export default function SheetHeader({
  hasActiveActivity,
  activeActivityLabel,
  activeActivityStep,
  onFormBack,
  onFormClose,
  isPicking,
  onPickClose,
  isFinding,
  selectedPlace,
  placeSub,
  onPlaceBack,
  selectedOpen,
  onOpenBack,
  ongoingActivity,
  ongoingElapsed,
  ongoingDistanceLabel,
  ongoingParticipantsCount,
  selectedZone,
  zoneParticipantsCount,
  onZoneBack,
  nearbyCount,
  happeningCount = 0,
}) {
  if (hasActiveActivity) {
    return (
      <>
        {onFormBack
          ? <BackButton onClick={onFormBack} label={t('Назад')} />
          : <span className={styles.sheetBackSpacer} />}
        <Title title={activeActivityLabel} sub={activeActivityStep} />
        {onFormClose && <BackButton onClick={onFormClose} Icon={CloseIcon} />}
      </>
    );
  }

  if (isPicking || isFinding) {
    return (
      <>
        <div className={styles.heroTitleBlockLeft}>
          <h2 className={styles.heroTitle}>{isPicking ? t('Що почнемо?') : t('Знайти місце')}</h2>
        </div>
        <BackButton onClick={onPickClose} Icon={CloseIcon} />
      </>
    );
  }

  if (selectedPlace) {
    return (
      <>
        <PlaceBadge group={selectedPlace.group} size={48} />
        <Title title={selectedPlace.name || t(selectedPlace.type)} sub={placeSub} />
        <BackButton onClick={onPlaceBack} Icon={CloseIcon} />
      </>
    );
  }

  if (selectedOpen) {
    const n = selectedOpen.spots_left;
    return (
      <>
        <Count value={n} forms={['місце', 'місця', 'місць']} label={t('Вільних місць: {n}', { n })} />
        <Title title={selectedOpen.title} sub={t('Відкрита активність')} />
        <BackButton onClick={onOpenBack} />
      </>
    );
  }

  if (ongoingActivity) {
    const n = ongoingParticipantsCount;
    return (
      <>
        <Count value={n} forms={PARTICIPANT_FORMS} label={t('Учасників: {n}', { n })} />
        <Title
          title={ongoingActivity.title || t('Збір')}
          sub={[ongoingActivity.place_name, ongoingDistanceLabel].filter(Boolean).join(' · ')}
        />
        <OngoingBadge activity={ongoingActivity} elapsed={ongoingElapsed} />
      </>
    );
  }

  if (selectedZone) {
    const n = zoneParticipantsCount;
    return (
      <>
        <Count value={n} forms={PARTICIPANT_FORMS} label={t('Учасників: {n}', { n })} />
        <Title title={selectedZone.title} sub={t('Радіус: {n} м', { n: selectedZone.radius || 80 })} />
        <BackButton onClick={onZoneBack} />
      </>
    );
  }

  return (
    <div className={styles.heroTitleBlockLeft}>
      <h2 className={styles.heroTitle}>{t('Поруч')}</h2>
      <p className={styles.nearbySummary}>
        <span><strong>{nearbyCount}</strong> {plural(nearbyCount, PEOPLE_FORMS)}</span>
        {happeningCount > 0 && (
          <span><strong>{happeningCount}</strong> {plural(happeningCount, HAPPENING_FORMS)}</span>
        )}
      </p>
    </div>
  );
}
