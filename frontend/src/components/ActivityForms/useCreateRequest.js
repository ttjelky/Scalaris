import { useCallback, useState } from 'react';
import api from '../../api/axios';
import { mapActivityErrors } from '../../utils/formErrors';

/** Перевірка, відправка нової активності й розкладання помилок сервера по полях. */
export default function useCreateRequest(onCreated) {
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [errors, setErrors] = useState({});

  const setError = useCallback((field, message) => setErrors((prev) => ({ ...prev, [field]: message })), []);

  /**
   * validate() → { поле: повідомлення }; buildBody() → тіло запиту.
   * Повертає знайдені помилки — за ними форма переходить на потрібний крок.
   */
  const submit = async (validate, buildBody) => {
    setServerError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return found;

    setSubmitting(true);
    try {
      const { data } = await api.post('/activities/', buildBody());
      onCreated?.(data);
      return {};
    } catch (err) {
      const { fields, general } = mapActivityErrors(err);
      setErrors(fields);
      setServerError(general);
      return fields;
    } finally {
      setSubmitting(false);
    }
  };

  return { submitting, serverError, errors, setErrors, setError, submit };
}
