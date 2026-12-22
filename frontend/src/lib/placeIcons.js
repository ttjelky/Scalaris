// Значки місць для MapLibre: кольоровий кружечок із контуром. Малюємо самі —
// так вони в кольорах бренду й не треба окремого файлу зі спрайтами.
import { GLYPH_PATHS } from './activityGlyphs';
import { placeGroup } from './places';
import { PLACE_COLORS } from './mapStyle';

const SIZE = 24;
const RATIO = 3;

function draw(group, theme) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * RATIO;
  canvas.height = SIZE * RATIO;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colors = PLACE_COLORS[theme];
  ctx.scale(RATIO, RATIO);
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1.5, 0, Math.PI * 2);
  ctx.fillStyle = colors[group];
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colors.ring;
  ctx.stroke();
  // малюнок 24×24 зменшуємо, щоб лишилось поле до краю
  const scale = 0.54;
  ctx.translate((SIZE * (1 - scale)) / 2, (SIZE * (1 - scale)) / 2);
  ctx.scale(scale, scale);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors.glyph;
  ctx.stroke(new Path2D(GLYPH_PATHS[placeGroup(group).glyph]));
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Карта сама просить значок, коли він уперше потрібен: «place-cafe-light» */
export function providePlaceIcons(gl) {
  gl.on('styleimagemissing', ({ id }) => {
    const [prefix, group, theme] = id.split('-');
    if (prefix !== 'place' || !PLACE_COLORS[theme]?.[group] || gl.hasImage(id)) return;
    gl.addImage(id, draw(group, theme), { pixelRatio: RATIO });
  });
}
