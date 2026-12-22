import { placeGroup } from '../../lib/places';
import ActivityGlyph from './ActivityGlyph';
import styles from './PlaceBadge.module.css';

/** Кружечок місця — того самого тону, що й на карті. */
export default function PlaceBadge({ group, size = 40 }) {
  return (
    <span className={styles.badge} style={{ '--tone': `var(--place-${group})`, '--size': `${size}px` }}>
      <ActivityGlyph id={placeGroup(group).glyph} size={Math.round(size / 2)} />
    </span>
  );
}
