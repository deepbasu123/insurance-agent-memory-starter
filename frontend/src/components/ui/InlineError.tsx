import { AlertTriangle } from 'lucide-react';
import styles from './ui.module.css';

export interface InlineErrorProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

/** An error shown inside the layout. It never blanks the page. */
export function InlineError({ title = 'Something went wrong', message, onRetry, retryLabel = 'Try again' }: InlineErrorProps) {
  return (
    <div role="alert" className={styles.inlineError}>
      <AlertTriangle size={18} aria-hidden="true" className={styles.errorIcon} />
      <div className={styles.errorBody}>
        <strong>{title}</strong>
        <span className={styles.errorMessage}>{message}</span>
        {onRetry ? (
          <div className={styles.errorActions}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              {retryLabel}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
