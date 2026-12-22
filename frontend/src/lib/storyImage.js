// Картинка для сторіс (1080×1920): форма маршруту, результат і назва. Карти й
// координат на ній навмисно немає — видно, як пробіг, але не де саме.
const W = 1080;
const H = 1920;
const MARGIN = 96;

function token(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Вписати маршрут [[lat, lng], …] у прямокутник, зберігши пропорції */
export function fitRoute(points, { x, y, width, height }) {
  const lat0 = points[0][0];
  const k = Math.cos((lat0 * Math.PI) / 180);
  const flat = points.map(([lat, lng]) => [lng * k, -lat]);
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const scale = Math.min(w ? width / w : Infinity, h ? height / h : Infinity);
  const s = Number.isFinite(scale) ? scale : 1;
  return flat.map(([px, py]) => [
    x + (px - minX) * s + (width - w * s) / 2,
    y + (py - minY) * s + (height - h * s) / 2,
  ]);
}

/** Зменшує кегль, доки рядок не вміститься */
function fitText(ctx, text, { size, weight, font, max }) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${font}`;
    px -= 4;
  } while (ctx.measureText(text).width > max && px > 28);
}

/**
 * @param {{ route, value, caption, title, date, tone }} data
 *   route — [[lat, lng], …]; value — головне число; tone — токен кольору
 * @returns {Promise<Blob>}
 */
export async function makeStoryImage({ route, value, caption, title, date, tone }) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const font = token('--font') || 'sans-serif';
  const ink = token('--on-accent');
  const max = W - 2 * MARGIN;

  ctx.fillStyle = token(tone);
  ctx.fillRect(0, 0, W, H);

  // маршрут — великим розчерком угорі
  if (route.length > 1) {
    const pts = fitRoute(route, { x: MARGIN + 30, y: 330, width: max - 60, height: 760 });
    const trace = () => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 26;
    trace();
    [[pts[0], '#ffffff'], [pts[pts.length - 1], token('--accent')]].forEach(([[px, py], color]) => {
      ctx.beginPath();
      ctx.arc(px, py, 34, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.stroke();
    });
  }

  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 60px ${font}`;
  ctx.fillText('Scalaris', MARGIN, 210);
  ctx.textAlign = 'right';
  ctx.font = `500 44px ${font}`;
  ctx.fillText(date, W - MARGIN, 210);
  ctx.textAlign = 'left';

  fitText(ctx, value, { size: 300, weight: 700, font, max });
  ctx.fillText(value, MARGIN - 10, 1440);
  fitText(ctx, caption, { size: 60, weight: 600, font, max });
  ctx.fillText(caption, MARGIN, 1540);
  fitText(ctx, title, { size: 60, weight: 500, font, max });
  ctx.fillText(title, MARGIN, 1625);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/png');
  });
}

/** Системне «Поділитися» з файлом; де його немає — завантаження. */
export async function shareImage(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
