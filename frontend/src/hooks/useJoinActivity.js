import { useState } from 'react';
import { joinActivity } from '../api/activities';
import { parseApiError } from '../utils/apiErrors';
import { t } from '../i18n';

/** Приєднатися до відкритої активності: одразу або заявкою, якщо автор схвалює. */
export default function useJoinActivity({ onJoined, onRequested, onError }) {
  const [pendingId, setPendingId] = useState(null);

  const join = async (activity) => {
    setPendingId(activity.id);
    try {
      const res = await joinActivity(activity.id);
      if (res.status === 202) onRequested(activity);
      else onJoined(res.data);
    } catch (err) {
      onError(parseApiError(err, { fallback: t('Не вдалося приєднатися.') }).generalError);
    } finally {
      setPendingId(null);
    }
  };

  return { join, pendingId };
}
