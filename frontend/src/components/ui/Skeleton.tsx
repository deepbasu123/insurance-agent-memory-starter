import styles from './ui.module.css';

export interface SkeletonProps {
  lines?: number;
  label?: string;
}

/** Placeholder bars while data loads. Announced once through the label, not per bar. */
export function Skeleton({ lines = 3, label = 'Loading' }: SkeletonProps) {
  return (
    <div className={styles.skeleton} role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} className={styles.skeletonBar} style={{ width: `${92 - ((index * 17) % 40)}%` }} aria-hidden="true" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
