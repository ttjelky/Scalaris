import api from '../api/axios';

// Web Push: підписка цього браузера на сповіщення (див. public/sw.js і
// backend/apps/users/push.py). Працює, лише якщо на сервері задано VAPID-ключі.

export function isPushSupported() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

/** 'unsupported' | 'unconfigured' | 'denied' | 'on' | 'off' */
export async function getPushState() {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const { data } = await api.get('/users/me/push/config/');
    if (!data?.public_key) return 'unconfigured';
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'on' : 'off';
  } catch {
    return 'unconfigured';
  }
}

export async function enablePush() {
  const { data } = await api.get('/users/me/push/config/');
  if (!data?.public_key) throw new Error('unconfigured');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('denied');
  const reg = await registration();
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(data.public_key),
  });
  await api.post('/users/me/push/', sub.toJSON());
}

export async function disablePush() {
  if (!isPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  // спершу в браузері: навіть без мережі сюди більше нічого не прийде
  await sub.unsubscribe();
  await api.delete('/users/me/push/', { data: { endpoint: sub.endpoint } });
}
