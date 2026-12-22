// Малюнки чотирьох активностей (viewBox 24×24, контур) — одні й ті самі на
// маркерах карти (HTML-рядок) і в інтерфейсі (ActivityGlyph).
export const GLYPHS = {
  // двоє сходяться в точці
  gathering:
    '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.4"/><path d="M2.5 19.5c0-3.3 2.4-5.5 5.5-5.5s5.5 2.2 5.5 5.5M16 14.2c3 0 5.2 1.8 5.5 4.8"/>',
  // фінішний прапор
  cross: '<path d="M5 21.5V3.5M5 4.5h13.5l-3 4.5 3 4.5H5"/>',
  // м'яч
  zone: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c3.6 3.4 3.6 9.4 0 12.8M18.4 5.6c-3.6 3.4-3.6 9.4 0 12.8"/>',
  // блискавка
  quest: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
};

export const CATEGORY_LABEL = { gathering: 'Збір', cross: 'Крос', quest: 'Квест', zone: 'Ігрова зона' };

export function glyphSvg(id, size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[id] || GLYPHS.gathering}</svg>`;
}
