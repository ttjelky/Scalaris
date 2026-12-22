import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/** Запрошення посиланням: після входу чи реєстрації повертаємо на /join/<код>. */
export default function usePendingJoin() {
  const navigate = useNavigate();
  useEffect(() => {
    let code = null;
    try {
      code = sessionStorage.getItem('scalaris:join');
      sessionStorage.removeItem('scalaris:join');
    } catch {
      // без сховища
    }
    if (code) navigate(`/join/${code}`, { replace: true });
  }, [navigate]);
}
