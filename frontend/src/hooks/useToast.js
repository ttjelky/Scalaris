import { useCallback, useEffect, useRef, useState } from 'react';

/** Коротке повідомлення, яке саме зникає. → [текст | null, показати(текст)] */
export default function useToast(duration = 3500) {
  const [message, setMessage] = useState(null);
  const timer = useRef(null);

  const show = useCallback((text) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), duration);
  }, [duration]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return [message, show];
}
