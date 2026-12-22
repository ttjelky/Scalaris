import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/axios';
import { locale, t } from '../../i18n';
import styles from './ActivityChat.module.css';

// Службові рядки сервер пише українською — перекладаємо відомі шаблони
function systemText(text) {
  let m = text.match(/^(.+) приєднується$/);
  if (m) return t('{name} приєднується', { name: m[1] });
  m = text.match(/^(.+) запізнюється на (\d+) хв$/);
  if (m) return t('{name} запізнюється на {n} хв', { name: m[1], n: m[2] });
  return text;
}

const QUICK_REPLIES = ['Я на місці', 'Запізнююсь 5 хв', 'Де ви?', 'Вже йду'];

/**
 * Чат учасників активності. Історія — REST (останні 50), нові повідомлення —
 * з сокета активності (incoming), відправка — POST.
 */
export default function ActivityChat({ activityId, currentUser, incoming = [], syncVersion = 0, readOnly, position }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);

  // перший стан сокета приходить одразу після відкриття — вдруге читати не треба
  const reloadKey = Math.max(0, syncVersion - 1);

  useEffect(() => {
    let cancelled = false;
    api.get(`/activities/${activityId}/messages/`)
      .then(({ data }) => { if (!cancelled) setHistory(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) setError(t('Не вдалося завантажити чат.')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [activityId, reloadKey]);

  // історія + нові з сокета без дублів (своє повідомлення приходить і в POST, і з сокета)
  const messages = useMemo(() => {
    const byId = new Map();
    [...history, ...incoming].forEach((m) => byId.set(m.id, m));
    return [...byId.values()].sort((a, b) => a.id - b.id);
  }, [history, incoming]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const post = async (payload) => {
    setSending(true);
    setError('');
    try {
      const { data } = await api.post(`/activities/${activityId}/messages/`, payload);
      setHistory((prev) => [...prev, data]);
      return true;
    } catch {
      setError(t('Повідомлення не надіслано. Спробуй ще раз.'));
      return false;
    } finally {
      setSending(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    if (await post({ text: value })) setText('');
  };

  const sendLocation = () => {
    if (!position || sending) return;
    post({ kind: 'location', latitude: position[0], longitude: position[1], text: '' });
  };

  const time = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={styles.chat}>
      <div className={styles.list} ref={listRef} aria-live="polite">
        {loading ? (
          <p className={styles.hint}>{t('Завантажуємо…')}</p>
        ) : messages.length === 0 ? (
          <p className={styles.hint}>{t('Поки тихо. Напиши, де ти — так легше знайтися.')}</p>
        ) : (
          messages.map((m) => {
            if (m.kind === 'system') {
              return <p key={m.id} className={styles.system}>{systemText(m.text)} · {time(m.created_at)}</p>;
            }
            const mine = m.author?.id === currentUser?.id;
            return (
              <div key={m.id} className={`${styles.message} ${mine ? styles.mine : ''}`}>
                {!mine && <span className={styles.author}>{m.author?.username}</span>}
                {m.kind === 'location' ? (
                  <a
                    className={`${styles.bubble} ${styles.locationBubble}`}
                    href={`https://www.openstreetmap.org/?mlat=${m.latitude}&mlon=${m.longitude}#map=18/${m.latitude}/${m.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    📍 {t('Моя точка на карті')}
                  </a>
                ) : (
                  <span className={styles.bubble}>{m.text}</span>
                )}
                <span className={styles.time}>{time(m.created_at)}</span>
              </div>
            );
          })
        )}
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {readOnly ? (
        <p className={styles.hint}>{t('Активність завершилась — чат лише для читання.')}</p>
      ) : (
        <>
          <div className={styles.quick} aria-label={t('Швидкі відповіді')}>
          {QUICK_REPLIES.map((q) => (
            <button key={q} type="button" className={styles.quickReply} onClick={() => post({ text: t(q) })} disabled={sending}>
              {t(q)}
            </button>
          ))}
          {position && (
            <button type="button" className={styles.quickReply} onClick={sendLocation} disabled={sending}>
              📍 {t('Моя точка')}
            </button>
          )}
        </div>
        <form className={styles.form} onSubmit={send}>
          <input
            className={styles.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder={t('Повідомлення учасникам')}
            aria-label={t('Повідомлення учасникам')}
          />
          <button className={styles.send} type="submit" disabled={sending || !text.trim()} aria-label={t('Надіслати')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
        </>
      )}
    </div>
  );
}
