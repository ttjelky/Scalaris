import { useEffect, useState } from 'react';
import { getFriends } from '../api/friends';

/** Список друзів для вибору людей. Помилка — просто порожній список. */
export default function useFriends() {
  const [friends, setFriends] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getFriends()
      .then(({ data }) => {
        if (!cancelled) setFriends(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return friends;
}
