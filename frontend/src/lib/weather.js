// Погода з Open-Meteo (без ключа). Координати округлюємо до ~1 км — точна
// позиція сторонньому сервісу не потрібна. Відповідь кешуємо на 30 хв.

const cache = new Map();

export async function fetchWeather(lat, lng) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60000) return hit.data;

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toFixed(2));
  url.searchParams.set('longitude', lng.toFixed(2));
  url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m');
  url.searchParams.set('forecast_days', '15');
  url.searchParams.set('timezone', 'auto');
  const res = await fetch(url);
  if (!res.ok) throw new Error('weather');
  const data = await res.json();
  cache.set(key, { at: Date.now(), data });
  return data;
}

/** Прогноз на годину, найближчу до `at` (Date) */
export function hourAt(forecast, at) {
  const times = forecast?.hourly?.time || [];
  if (!times.length) return null;
  const target = at.getTime();
  let best = 0;
  let bestDiff = Infinity;
  times.forEach((iso, i) => {
    const diff = Math.abs(new Date(iso).getTime() - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  });
  if (bestDiff > 2 * 3600000) return null;
  const h = forecast.hourly;
  return {
    temp: Math.round(h.temperature_2m[best]),
    rain: h.precipitation_probability?.[best] ?? 0,
    code: h.weather_code[best],
    wind: Math.round(h.wind_speed_10m?.[best] ?? 0),
  };
}

// WMO weather codes → значок
export function weatherIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧️';
  if (code <= 77 || code === 85 || code === 86) return '❄️';
  return '⛈️';
}
