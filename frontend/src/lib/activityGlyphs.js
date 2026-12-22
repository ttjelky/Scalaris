// Малюнки активностей і місць (viewBox 24×24, контур) — одні й ті самі на
// маркерах карти (HTML-рядок), в інтерфейсі (ActivityGlyph) і на canvas карти.

// Лише контури: з них lib/placeIcons.js малює значки місць
export const GLYPH_PATHS = {
  coffee: 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2.5M12 3v2.5',
  food: 'M7 3v18M4 3v4.5a3 3 0 0 0 6 0V3M17 21V3c-2.5 1.5-3.5 4.5-3.5 8.5H17',
  walk: 'M12 21.5V13M12 3a5 5 0 0 0-4.8 6.4A4 4 0 0 0 8 17.2h8a4 4 0 0 0 .8-7.8A5 5 0 0 0 12 3z',
  ball: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 3v18M3 12h18M5.6 5.6c3.6 3.4 3.6 9.4 0 12.8M18.4 5.6c-3.6 3.4-3.6 9.4 0 12.8',
  workout: 'M8 12h8M4.5 9v6M8 6.5v11M16 6.5v11M19.5 9v6',
  games: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  culture: 'M3 9.5 12 4l9 5.5zM4 20h16M6.5 12.5V17M12 12.5V17M17.5 12.5V17',
  transit: 'M8 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5 11h14M8.5 17 7 20.5M15.5 17l1.5 3.5',
  shop: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1',
  point: 'M12 21.5C8.5 17.5 5 14 5 10a7 7 0 0 1 14 0c0 4-3.5 7.5-7 11.5zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  // компас
  hunt: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z',
  // фінішний прапор
  cross: 'M5 21.5V3.5M5 4.5h13.5l-3 4.5 3 4.5H5',
  // блискавка
  quest: 'M13 2.5 5 13.5h6l-1 8 8-11h-6z',
};

export const GLYPHS = {
  ...Object.fromEntries(Object.entries(GLYPH_PATHS).map(([id, d]) => [id, `<path d="${d}"/>`])),
  // двоє сходяться в точці
  gathering:
    '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.4"/><path d="M2.5 19.5c0-3.3 2.4-5.5 5.5-5.5s5.5 2.2 5.5 5.5M16 14.2c3 0 5.2 1.8 5.5 4.8"/>',
  zone: `<path d="${GLYPH_PATHS.ball}"/>`,
};

export function glyphSvg(id, size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[id] || GLYPHS.gathering}</svg>`;
}
