import { useRef, type ReactNode } from 'react';
import { Sheet } from './Sheet';
import styles from './ui.module.css';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A centred confirmation. Focus starts on Cancel, so Enter does not confirm a destructive action. */
export function ConfirmDialog({ open, title, body, confirmLabel, tone = 'default', busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      side="center"
      initialFocus={cancelRef}
      footer={
        <>
          <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working' : confirmLabel}
          </button>
        </>
      }
    >
      <div className={styles.confirmBody}>{body}</div>
    </Sheet>
  );
}
