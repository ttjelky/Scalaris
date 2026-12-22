import { useEffect, useState } from 'react';
import api from '../../../api/axios';
import { t } from '../../../i18n';

/** Профіль за id; без id — власний. */
export default function useProfile(id) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.get(id ? `/users/${id}/` : '/users/me/')
      .then(({ data }) => { if (!cancelled) setProfile(data); })
      .catch(() => { if (!cancelled) setError(t('Не вдалося завантажити профіль.')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  return { profile, setProfile, loading, error };
}
