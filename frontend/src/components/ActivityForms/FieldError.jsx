import { AlertIcon } from '../icons';
import styles from '../../styles/sheetForm.module.css';

export default function FieldError({ children }) {
  if (!children) return null;
  return <div className={styles.fieldError} role="alert"><AlertIcon />{children}</div>;
}
