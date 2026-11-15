import { useSyncExternalStore } from 'react';

// Налаштування вигляду цього пристрою: тема й «менше анімації».
// Зберігаються в localStorage і ставляться атрибутами на <html>
// (data-theme / data-motion) — CSS-токени перемикаються саме від них.

const THEME_KEY = 'scalaris:theme'; // 'system' | 'light' | 'dark'
const MOTION_KEY = 'scalaris:motion'; // 'system' | 'reduced'

const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function read(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // приватний режим або заблоковане сховище — налаштування живе до перезавантаження
  }
}

let state = {
  theme: read(THEME_KEY, 'system'),
  motion: read(MOTION_KEY, 'system'),
};

const listeners = new Set();

function resolvedTheme(theme = state.theme) {
  if (theme === 'system') return darkQuery?.matches ? 'dark' : 'light';
  return theme;
}

function apply() {
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme();
  if (state.motion === 'reduced') root.dataset.motion = 'reduced';
  else delete root.dataset.motion;
  // колір смуг браузера й «чубчика» на телефоні — як фон сторінки
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolvedTheme() === 'dark' ? '#121212' : '#ececec');
}

function emit() {
  apply();
  state = { ...state };
  listeners.forEach((l) => l());
}

darkQuery?.addEventListener?.('change', () => {
  if (state.theme === 'system') emit();
});

export function initPreferences() {
  apply();
}

export function setTheme(theme) {
  state.theme = theme;
  write(THEME_KEY, theme);
  emit();
}

export function setMotion(motion) {
  state.motion = motion;
  write(MOTION_KEY, motion);
  emit();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreferences() {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => state);
  return { ...snapshot, resolvedTheme: resolvedTheme(snapshot.theme) };
}
