import { useState } from 'react';
import api from '../../../api/axios';
import { useAuth } from '../../../context/AuthContext';
import { t } from '../../../i18n';

/** «Видно мене на карті»: одразу міняємо на екрані, а якщо сервер відмовив — повертаємо. */
export default function useVisibility(onNotice) {
  const { user, updateUser } = useAuth();
  const [toggling, setToggling] = useState(false);
  const visible = user?.is_visible_on_map ?? true;

  const toggle = async () => {
    const next = !visible;
    updateUser({ is_visible_on_map: next });
    setToggling(true);
    try {
      await api.patch('/users/me/', { is_visible_on_map: next });
      onNotice(next ? t('Тебе знову видно на карті') : t('Тебе більше не видно на карті'));
    } catch {
      updateUser({ is_visible_on_map: !next });
      onNotice(t('Не вдалося змінити видимість'));
    } finally {
      setToggling(false);
    }
  };

  return { visible, toggling, toggle };
}
