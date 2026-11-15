import { createContext, useContext } from 'react';

// Контекст лічильника сповіщень. Провайдер — NotificationsContext.jsx
export const NotificationsContext = createContext({ notifCount: 0, version: 0, refreshCount: () => {} });

export function useNotificationsContext() {
  return useContext(NotificationsContext);
}
