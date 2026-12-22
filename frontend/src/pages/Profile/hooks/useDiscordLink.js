import { useState } from 'react';
import api from '../../../api/axios';
import { parseApiError } from '../../../utils/apiErrors';
import { MissingDiscordClientIdError, redirectToDiscordAuthorize } from '../../../utils/discordAuth';
import { t } from '../../../i18n';

/** Прив'язати або від'єднати Discord. */
export default function useDiscordLink({ onUnlinked }) {
  const [unlinking, setUnlinking] = useState(false);
  const [error, setError] = useState('');

  const connect = () => {
    setError('');
    try {
      redirectToDiscordAuthorize({ scope: 'identify' });
    } catch (err) {
      setError(err instanceof MissingDiscordClientIdError
        ? t('Discord тимчасово недоступний.')
        : t('Не вдалося підключити Discord. Спробуй ще раз.'));
    }
  };

  const disconnect = async () => {
    setUnlinking(true);
    setError('');
    try {
      await api.delete('/users/oauth/discord/unlink/');
      onUnlinked();
    } catch (err) {
      setError(parseApiError(err, { fallback: t('Не вдалося відʼєднати Discord. Спробуй ще раз.') }).generalError);
    } finally {
      setUnlinking(false);
    }
  };

  return { unlinking, error, connect, disconnect };
}
