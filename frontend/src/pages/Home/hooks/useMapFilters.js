import { useCallback, useState } from 'react';
import { loadFilters, saveFilters } from '../../../lib/mapFilters';

/** Фільтри карти, збережені на пристрої. */
export default function useMapFilters() {
  const [filters, setState] = useState(loadFilters);

  const setFilters = useCallback((next) => {
    setState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      saveFilters(value);
      return value;
    });
  }, []);

  return [filters, setFilters];
}
