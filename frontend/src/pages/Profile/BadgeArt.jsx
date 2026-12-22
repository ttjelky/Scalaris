import styles from './ProfileStats.module.css';

// Малюнок (viewBox 24×24, контур) і тон кожного досягнення
const ART = {
  first_gathering: ['--pin-gathering', 'M12 21s-7-6-7-11.2a7 7 0 0 1 14 0C19 15 12 21 12 21zM9.5 10l1.8 1.8L14.8 8.3'],
  first_cross: ['--pin-cross', 'M6 21V4M6 5h12l-3 4 3 4H6'],
  quest_10km: ['--pin-quest', 'M3 19l6-10 4 6 2-3 6 7zM15 6.5h.01'],
  quest_win: ['--person-6', 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 4 4M16 6h3.5a3.5 3.5 0 0 1-4 4M12 13v4M8.5 20h7'],
  early_bird: ['--person-3', 'M4 18h16M7 18a5 5 0 0 1 10 0M12 5v4M5 9.5l2 2M19 9.5l-2 2'],
  host_5: ['--pin-zone', 'M4 10v4h3l7 4V6l-7 4zM17.5 9a4 4 0 0 1 0 6'],
  streak_4: ['--person-1', 'M12 3c1 4 5 5.5 5 10.5A5 5 0 0 1 12 19a5 5 0 0 1-5-5c0-2 1-3 2-4 .5 1.5 1.5 2 2 2 .5-3-.5-6 1-9z'],
  social_5: ['--person-5', 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 11a2.5 2.5 0 1 0 0-5M2.5 19c0-3 2.3-5 5.5-5s5.5 2 5.5 5M16 14c3 0 5 1.8 5.5 5'],
  kudos_10: ['--person-1', 'M12 19.5S4.5 15 4.5 9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7.5 1.5c0 5.5-7.5 10-7.5 10z'],
};
const FALLBACK = ['--pin-gathering', 'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z'];

/** Медаль досягнення: здобута — яскрава, решта — світлим контуром того ж тону. */
export default function BadgeArt({ id, earned, size = 64 }) {
  const [tone, path] = ART[id] || FALLBACK;
  return (
    <svg
      className={`${styles.medal} ${earned ? styles.medalEarned : ''}`}
      style={{ '--tone': `var(${tone})` }}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <path className={styles.medalShape} d="M32 3c5 0 7 5 11.5 6.5S54 9 57 13s-.5 8.5.5 13S63 33 61 38s-7 5-10 9-3 9.5-8 11-7.5-3-11-3-6 4.5-11 3-5-7-8-11-8-4-10-9 2.5-7.5 3.5-12S4 17 7 13s8.5-1.5 13-3.5S27 3 32 3z" />
      <g className={styles.medalGlyph} transform="translate(17 16) scale(1.25)"><path d={path} /></g>
    </svg>
  );
}
