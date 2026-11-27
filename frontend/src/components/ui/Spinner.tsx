import styles from './ui.module.css';

/** A small rotating ring. Pair it with visible text that says what is happening. */
export function Spinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}
