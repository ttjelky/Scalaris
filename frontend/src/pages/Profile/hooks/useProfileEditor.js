import { useEffect, useState } from 'react';
import api from '../../../api/axios';
import { parseApiError } from '../../../utils/apiErrors';
import { t } from '../../../i18n';

/** Чернетка профілю: про себе, телефон, фото. */
export default function useProfileEditor({ profile, onSaved }) {
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // адресу прев'ю звільняємо, щойно фото змінили або форму закрили
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const start = () => {
    setError('');
    setDraft({ bio: profile.bio || '', phone: profile.phone || '', avatar: null });
  };
  const close = () => {
    setDraft(null);
    setPreview(null);
  };
  const change = (fields) => setDraft((prev) => ({ ...prev, ...fields }));

  const pickAvatar = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    change({ avatar: file });
    setPreview(URL.createObjectURL(file));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const body = new FormData();
      body.append('bio', draft.bio);
      body.append('phone', draft.phone);
      if (draft.avatar) body.append('avatar', draft.avatar);
      // Content-Type із межею частин браузер поставить сам
      const { data } = await api.patch('/users/me/', body);
      onSaved(data);
      close();
    } catch (err) {
      // найчастіше це фото: завелике або не той формат — кажемо, що саме не так
      const { fieldErrors, generalError } = parseApiError(err, { fallback: t('Не вдалося зберегти зміни. Спробуй ще раз.') });
      setError(generalError || Object.values(fieldErrors).join(' '));
    } finally {
      setSaving(false);
    }
  };

  return { editing: Boolean(draft), draft, preview, saving, error, start, close, change, pickAvatar, save };
}
