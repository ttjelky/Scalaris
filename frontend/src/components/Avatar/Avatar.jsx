import { useState } from 'react';
import { personTone } from '../../lib/personTone';

/**
 * Фото людини або перша літера імені, якщо фото немає чи воно не завантажилось.
 * Вигляд задають класи екрана (img — фото, fallback — літера), колір — сама людина.
 */
export default function Avatar({ person, img, fallback }) {
  const [brokenSrc, setBrokenSrc] = useState(null);

  if (person?.avatar && person.avatar !== brokenSrc) {
    return <img src={person.avatar} alt="" className={img} onError={() => setBrokenSrc(person.avatar)} />;
  }
  return (
    <span className={fallback} style={{ background: personTone(person?.id), color: 'var(--on-pastel)' }}>
      {(person?.username || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}
