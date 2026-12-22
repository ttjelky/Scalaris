import { useEffect, useRef } from 'react';
import { t } from '../../i18n';
import SheetHeader from './SheetHeader';
import styles from './BottomSheet.module.css';

// верхній і нижній відступи згорнутої шторки (.sheetCollapsed)
const COLLAPSED_PADDING = 28;

// The draggable bottom sheet shell: scrim, collapse/expand hero header (its
// variants live in SheetHeader.jsx), and a slot for whatever body content
// Home decides to render below it (activity form / ongoing activity /
// selected zone / nearby users list).
//
// `peek` — те, що видно й у згорнутій шторці (картки поруч, «Почати»). Висоту
// згорнутої шторки міряємо і віддаємо в --sheet-peek: від неї відраховують
// відступ тост, бейдж фільтра й підпис карти.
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
  filterLabel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onHeaderClick,
  onScrimClick,
  view,
  peek,
  children,
  ...header
}) {
  const isCollapsed = !isClosing && sheetState === 'collapsed';

  // згорнули прокручену шторку або в ній інший вміст (view) — шапка має знову бути вгорі
  useEffect(() => {
    if (sheetRef?.current) sheetRef.current.scrollTop = 0;
  }, [isCollapsed, view, sheetRef]);

  const visibleRef = useRef(null);
  useEffect(() => {
    const node = visibleRef.current;
    const host = sheetRef?.current?.parentElement;
    if (!node || !host || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      host.style.setProperty('--sheet-peek', `${node.offsetHeight + COLLAPSED_PADDING}px`);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [sheetRef]);

  const sheetClassName = [
    styles.sheet,
    isCollapsed && styles.sheetCollapsed,
    isDragging && styles.sheetDragging,
    isClosing && styles.sheetClosing,
    hasActiveActivity && styles.sheetForm,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div
        className={`${styles.scrim} ${sheetState === 'expanded' && !hasActiveActivity ? styles.scrimVisible : ''}`}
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
        <div ref={visibleRef}>
          <div
            className={styles.sheetHeader}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onClick={onHeaderClick}
          >
            {/* форму закривають хрестиком: випадковий дотик не має стерти введене */}
            {!hasActiveActivity && <button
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
            />}

            <div className={styles.heroRow}>
              <SheetHeader hasActiveActivity={hasActiveActivity} {...header} />
            </div>
          </div>
          {peek}
        </div>

        {/* у згорнутій шторці вміст не видно — тож до нього не дістатися й клавіатурою */}
        <div className={styles.sheetContent} inert={isCollapsed}>{children}</div>
      </div>
    </>
  );
}
