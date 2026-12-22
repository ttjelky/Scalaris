/** Чи просили менше руху: у системі або в меню застосунку */
export function prefersReducedMotion() {
  if (typeof window === 'undefined') return true;
  return document.documentElement.dataset.motion === 'reduced'
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}
