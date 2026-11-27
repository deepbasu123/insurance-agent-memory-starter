import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import styles from './Sheet.module.css';

const FOCUSABLE =
  'a[href], button:not([disabled]):not([aria-disabled="true"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Only the uppermost sheet handles keys. The context drawer can open entry and SQL sheets.
const panels: HTMLElement[] = [];
let originalOverflow = '';
let originalRootInert = false;
function syncModals() {
  const root = document.getElementById('root');
  if (root) root.inert = panels.length > 0 || originalRootInert;
  panels.forEach((panel, index) => { panel.inert = index !== panels.length - 1; });
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** right: side drawer. bottom: sheet from the bottom edge. center: modal dialog. */
  side?: 'right' | 'bottom' | 'center';
  /**
   * neutral: the shopper's colours. dbx-light and dbx-dark: the Databricks panels (behind the scenes).
   */
  theme?: 'neutral' | 'dbx-light' | 'dbx-dark';
  /** Element to focus when the sheet opens. Defaults to the first focusable element. */
  initialFocus?: RefObject<HTMLElement | null>;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Modal panel with a portal, a focus trap, Escape to close, focus restore on close and
 * a scroll lock on the page. Used for drawers, the SQL sheet and confirm dialogs.
 */
export function Sheet({ open, onClose, title, subtitle, side = 'right', theme = 'neutral', initialFocus, footer, children }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (!panel) return undefined;
    if (panels.length === 0) {
      originalOverflow = document.body.style.overflow;
      originalRootInert = document.getElementById('root')?.inert ?? false;
    }
    panels.push(panel);
    document.body.style.overflow = 'hidden';
    syncModals();

    const target = initialFocus?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current;
    target?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (panels[panels.length - 1] !== panel) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const index = panels.indexOf(panel);
      if (index !== -1) panels.splice(index, 1);
      syncModals();
      if (panels.length === 0) document.body.style.overflow = originalOverflow;
      if (previous?.isConnected && !previous.closest('[inert]')) previous.focus();
    };
  }, [open, initialFocus]);

  if (!open) return null;

  const themeClass = theme === 'neutral' ? '' : theme;

  return createPortal(
    <div
      className={`${styles.overlay} ${styles[`overlay_${side}`]}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role={side === 'center' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={[styles.panel, styles[`panel_${side}`], themeClass].filter(Boolean).join(' ')}
      >
        <header className={styles.header}>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
          <button type="button" className={`btn btn-secondary btn-sm btn-icon ${styles.close}`} aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer ? <footer className={styles.footer}>{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
