import { getFreshAccessToken } from '../api/axios';

// Один спосіб відкривати WebSocket до бекенду для всього застосунку:
//   • авторизація першим повідомленням {type: 'auth', token} — токен не йде в URL
//     і не осідає в логах;
//   • перед кожним підключенням токен оновлюється, якщо от-от прострочиться;
//   • автоматичне перепідключення з наростаючою паузою (1 → 30 с);
//   • 4003 (немає доступу) — не перепідключаємось; 4001 — пробуємо ще раз
//     зі свіжим токеном, а після трьох відмов поспіль зупиняємось.

const MAX_DELAY = 30000;

export function openSocket(path, { onMessage, onOpen } = {}) {
  let socket = null;
  let stopped = false;
  let delay = 1000;
  let authFailures = 0;
  let timer = null;

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${protocol}//${window.location.host}/api/ws/${path}`;

  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(connect, delay);
    delay = Math.min(delay * 2, MAX_DELAY);
  };

  async function connect() {
    if (stopped) return;
    const token = await getFreshAccessToken();
    if (stopped) return;
    if (!token) {
      schedule();
      return;
    }

    try {
      socket = new WebSocket(url);
    } catch {
      schedule();
      return;
    }

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'auth', token }));
      delay = 1000;
      onOpen?.();
    };

    socket.onmessage = (e) => {
      authFailures = 0;
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }
      onMessage?.(data);
    };

    socket.onclose = (e) => {
      socket = null;
      if (stopped || e.code === 4003) return;
      if (e.code === 4001) {
        authFailures += 1;
        if (authFailures >= 3) return;
      }
      schedule();
    };
  }

  connect();

  return {
    send(data) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      if (socket && socket.readyState <= WebSocket.OPEN) socket.close();
      socket = null;
    },
  };
}
