// Переклади. Ключ — сам український текст: t('Люди поруч').
// Українська — мова за замовчуванням і джерело; en.js — словник «укр → англ».
// Якщо перекладу немає, показуємо українське — інтерфейс ніколи не порожній.
//
// Мова: вибір у налаштуваннях → інакше мова пристрою (uk/ru → українська,
// решта → англійська). Зміна мови перезавантажує сторінку — так кожен t()
// у будь-якому модулі гарантовано бачить нову мову.
import en from './en';

const KEY = 'scalaris:lang';
export const LANGUAGES = [
  { id: 'uk', label: 'Українська' },
  { id: 'en', label: 'English' },
];

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'uk' || saved === 'en') return saved;
  } catch {
    // без сховища — за мовою пристрою
  }
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'uk';
  return /^(uk|ru|be)/i.test(nav) ? 'uk' : 'en';
}

let lang = detect();

if (typeof document !== 'undefined') {
  document.documentElement.lang = lang;
}

export function getLang() {
  return lang;
}

export function setLang(next) {
  if (next === lang) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // ігноруємо
  }
  window.location.reload();
}

/** t('Привіт, {name}', { name }) */
export function t(text, vars) {
  let out = lang === 'en' ? (en[text] ?? text) : text;
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
  }
  return out;
}

/** Українські форми множини: plural(n, ['учасник', 'учасники', 'учасників']).
 *  Для англійської — друга форма словника (en[one] / en[many]). */
export function plural(n, [one, few, many]) {
  if (lang === 'en') return n === 1 ? t(one) : t(many);
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Мова для Intl (дати, числа) */
export function locale() {
  return lang === 'en' ? 'en-GB' : 'uk-UA';
}
