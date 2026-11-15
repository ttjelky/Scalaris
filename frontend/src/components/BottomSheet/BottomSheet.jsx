import { formatClock } from '../../utils/activity';
import { locale, plural, t } from '../../i18n';
import styles from './BottomSheet.module.css';

// The draggable bottom sheet shell: scrim, collapse/expand hero header (4
// variants depending on what's active), and a slot for whatever body content
// Home decides to render below it (activity form / ongoing activity /
// selected zone / nearby users list).
//
// NOTE: OngoingActivityPanel, ZonePanel and NearbyUsersList import their
// classes (heroText, userList, ongoingWrap, leaveBtn, etc.) from this same
// BottomSheet.module.css rather than their own stylesheets. That's because
// several rules here key off ancestor state defined in this file (e.g.
// ".sheetCollapsed .heroText" or ".sheetDragging .userList"), and CSS
// Modules only match those selectors when both sides come from the same
// compiled module. Splitting them into separate files would silently break
// the collapse/expand animations.
export default function BottomSheet({
  sheetRef,
  sheetState,
  isDragging,
  isClosing,
  hasActiveActivity,
  activeActivityLabel,
  ongoingActivity,
  ongoingElapsed,
  ongoingDistanceLabel,
  ongoingParticipantsCount,
  selectedZone,
  zoneParticipantsCount,
  selectedOpen,
  onOpenBack,
  nearbyCount,
  filterLabel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onHeaderClick,
  onZoneBack,
  onScrimClick,
  children,
}) {
  const sheetClassName = [
    styles.sheet,
    !isClosing && sheetState === 'collapsed' && styles.sheetCollapsed,
    isDragging && styles.sheetDragging,
    isClosing && styles.sheetClosing,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div
        className={`${styles.scrim} ${sheetState === 'expanded' ? styles.scrimVisible : ''}`}
        onClick={() => !hasActiveActivity && onScrimClick()}
        aria-hidden="true"
      />

      {filterLabel && sheetState !== 'expanded' && (
        <span className={styles.filterBadge}>{filterLabel}</span>
      )}

      <div ref={sheetRef} className={sheetClassName}>
        {/* Шапку можна тягнути й клацати мишею; для клавіатури й скрінрідерів
            розгортання — окрема кнопка-ручка (раніше вся шапка була role=button
            і містила всередині ще одну кнопку — вкладені інтерактивні елементи). */}
        <div
          className={styles.sheetHeader}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onClick={onHeaderClick}
        >
          <button
            type="button"
            className={styles.sheetHandle}
            aria-expanded={sheetState === 'expanded'}
            aria-label={sheetState === 'expanded' ? t('Згорнути панель') : t('Розгорнути панель')}
            onClick={(e) => {
              e.stopPropagation();
              onHeaderClick();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onHeaderClick();
              }
            }}
          />

          <div className={styles.heroRow}>
            {hasActiveActivity ? (
              <div className={styles.heroTitleBlock}>
                <h2 className={styles.heroTitle}>{activeActivityLabel}</h2>
              </div>
            ) : selectedOpen ? (
              <>
                <div className={styles.heroRowParticipants}>
                  <div className={styles.heroParticipantsCircle} aria-label={t('Вільних місць: {n}', { n: selectedOpen.spots_left })}>
                    {selectedOpen.spots_left}
                  </div>
                  <span className={styles.heroRowParticipantsLabel}>
                    {plural(selectedOpen.spots_left, ['місце', 'місця', 'місць'])}
                  </span>
                </div>
                <div className={styles.heroTitleBlock}>
                  <h2 className={styles.heroTitle}>{selectedOpen.title}</h2>
                  <p className={styles.heroDistance}>{t('Відкрита активність')}</p>
                </div>
                <button
                  type="button"
                  className={styles.sheetBackBtn}
                  onClick={(e) => { e.stopPropagation(); onOpenBack(); }}
                  aria-label={t('Закрити')}
                >
                  ←
                </button>
              </>
            ) : ongoingActivity ? (
              <>
                <div className={styles.heroRowParticipants}>
                  <div
                    className={styles.heroParticipantsCircle}
                    aria-label={t('Учасників: {n}', { n: ongoingParticipantsCount })}
                  >
                    {ongoingParticipantsCount}
                  </div>
                  <span className={styles.heroRowParticipantsLabel}>
                    {plural(ongoingParticipantsCount, ['учасник', 'учасники', 'учасників'])}
                  </span>
                </div>
                <div className={styles.heroTitleBlock}>
                  <h2 className={styles.heroTitle}>{ongoingActivity.title || t('Збір')}</h2>
                  {(ongoingDistanceLabel || ongoingActivity.place_name) && (
                    <p className={styles.heroDistance}>
                      {[ongoingActivity.place_name, ongoingDistanceLabel].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                {ongoingActivity.live_status === 'pending' && ongoingActivity.scheduled_at ? (
                  <div className={styles.heroBadgeBlock}>
                    <div className={styles.heroBadge}>
                      <span className={`${styles.heroBadgeValue} ${styles.heroBadgeValueClock}`}>
                        {new Date(ongoingActivity.scheduled_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <span className={styles.heroBadgeLabel}>{t('старт')}</span>
                  </div>
                ) : (
                <div className={styles.heroBadgeBlock}>
                  <div className={styles.heroBadge}>
                    <span className={`${styles.heroBadgeValue} ${styles.heroBadgeValueClock}`}>
                      {ongoingActivity.duration_seconds
                        ? formatClock(Math.max(0, ongoingActivity.duration_seconds * 1000 - ongoingElapsed))
                        : formatClock(ongoingElapsed)}
                    </span>
                  </div>
                  <span className={styles.heroBadgeLabel}>
                    {ongoingActivity.duration_seconds ? t('залишилось') : t('триває')}
                  </span>
                </div>
                )}
              </>
            ) : selectedZone ? (
              <>
                <div className={styles.heroRowParticipants}>
                  <div
                    className={styles.heroParticipantsCircle}
                    aria-label={t('Учасників: {n}', { n: zoneParticipantsCount })}
                  >
                    {zoneParticipantsCount}
                  </div>
                  <span className={styles.heroRowParticipantsLabel}>
                    {plural(zoneParticipantsCount, ['учасник', 'учасники', 'учасників'])}
                  </span>
                </div>
                <div className={styles.heroTitleBlock}>
                  <h2 className={styles.heroTitle}>{selectedZone.title}</h2>
                  <p className={styles.heroDistance}>{t('Радіус: {n} м', { n: selectedZone.radius || 80 })}</p>
                </div>
                <button
                  type="button"
                  className={styles.sheetBackBtn}
                  onClick={(e) => { e.stopPropagation(); onZoneBack(); }}
                  aria-label={t('Закрити')}
                >
                  ←
                </button>
              </>
            ) : (
              <>
                <div className={styles.heroTitleBlockLeft}>
                  <p className={styles.kicker}>{t('Твоя зона активності')}</p>
                  <h2 className={styles.heroTitle}>{t('Люди поруч')}</h2>
                </div>
                <div className={styles.heroBadgeBlock}>
                  <div className={styles.heroBadge}>
                    <span key={nearbyCount} className={styles.heroBadgeValue}>
                      {nearbyCount}
                    </span>
                  </div>
                  <span className={styles.heroBadgeLabel}>{t('поруч')}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {children}
      </div>
    </>
  );
}
