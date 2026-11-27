import { X } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import styles from './Toaster.module.css';

/** Short confirmations and failures, bottom right. Polite live region, so screen readers hear them. */
export function Toaster() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`${styles.toast} ${styles[item.tone]}`}>
          <span className={styles.message}>{item.message}</span>
          <button type="button" className={styles.dismiss} aria-label="Dismiss notification" onClick={() => dismissToast(item.id)}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
