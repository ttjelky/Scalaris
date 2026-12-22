import { GLYPHS } from '../../lib/activityGlyphs';

/** Значок активності; колір бере з тексту. Вміст — наші константи, не дані. */
export default function ActivityGlyph({ id, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: GLYPHS[id] || GLYPHS.gathering }}
    />
  );
}
