import { useCallback, useEffect, useRef, useState } from 'react';
import { NotificationsContext } from './notificationsStore';
import { openSocket } from '../lib/socket';
import { useAuth } from './AuthContext';

// Один WebSocket сповіщень на весь застосунок. Раніше кожен Navbar відкривав
// свій (на головній — два одночасно).
//
// version зростає з кожним оновленням лічильника — сторінка сповіщень
// перезавантажує список, щойно приходить новий запит чи запрошення.

export function NotificationsProvider({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const [notifCount, setNotifCount] = useState(0);
  const [version, setVersion] = useState(0);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || loading) {
      setNotifCount(0);
      return undefined;
    }
    const socket = openSocket('notifications/', {
      onMessage: (data) => {
        if (data.type === 'notification_count') {
          setNotifCount(data.count || 0);
          setVersion((v) => v + 1);
        }
      },
    });
    socketRef.current = socket;
    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [isAuthenticated, loading]);

  const refreshCount = useCallback(() => socketRef.current?.send({ type: 'get_count' }), []);

  return (
    <NotificationsContext.Provider value={{ notifCount, version, refreshCount }}>
      {children}
    </NotificationsContext.Provider>
  );
}
