import { useNotificationsContext } from '../context/notificationsStore';

/**
 * Лічильник сповіщень. Сам сокет живе в NotificationsProvider (один на застосунок);
 * хук лише читає його стан. Аргумент лишено для сумісності зі старими викликами.
 *
 * @returns {{ notifCount: number, version: number, refreshCount: () => void }}
 */
// eslint-disable-next-line no-unused-vars
export default function useNotifications(_enabled) {
  return useNotificationsContext();
}
