import { useId, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ExternalLink, Minus, X } from 'lucide-react';
import { formatMs } from '../lib/format';
import type { WorkspaceLink } from '../types';
import type { RowTone } from './activity';
import styles from './activity.module.css';

const TONE_WORD: Record<RowTone, string> = { done: 'Done', running: 'Running', error: 'Failed', muted: 'Skipped' };

function Glyph({ tone }: { tone: RowTone }) {
  if (tone === 'running') return <span className={styles.spin} aria-hidden="true" />;
  if (tone === 'done') {
    return (
      <span className={`${styles.glyph} ${styles.glyphOk}`} aria-hidden="true">
        <Check size={12} strokeWidth={3} />
      </span>
    );
  }
  if (tone === 'error') {
    return (
      <span className={`${styles.glyph} ${styles.glyphFail}`} aria-hidden="true">
        <X size={12} strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className={`${styles.glyph} ${styles.glyphMuted}`} aria-hidden="true">
      <Minus size={12} strokeWidth={2.5} />
    </span>
  );
}

export interface RowShellProps {
  tone: RowTone;
  /** Plain text of the row. It is the accessible name of the link. */
  label: string;
  title: ReactNode;
  titleTag?: ReactNode;
  detail?: ReactNode;
  /** Status chips under the row. Kept outside the link, because a list cannot sit inside an anchor. */
  badges?: ReactNode;
  ms?: number | null;
  link?: WorkspaceLink | null;
  /** The step as a span in the turn's trace. Shown as its own action, never inside the link. */
  spanLink?: WorkspaceLink | null;
  /** The span can be opened only after the turn has finished. Before that the action is shown dimmed. */
  spanReady?: boolean;
  /** The expandable detail. Omit for a row with nothing to expand. */
  details?: ReactNode;
  /** A compact result that stays visible while the full tool arguments remain collapsed. */
  preview?: ReactNode;
}

/**
 * One row of an activity block or the pipeline block. With a link, the whole row (except the chevron) opens the
 * Databricks page in a new tab. The chevron expands the detail in place.
 */
export function RowShell({
  tone,
  label,
  title,
  titleTag = null,
  detail = null,
  badges = null,
  ms = null,
  link = null,
  spanLink = null,
  spanReady = false,
  details = null,
  preview = null,
}: RowShellProps) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const expandable = details !== null && details !== undefined && details !== false;

  const body = (
    <>
      <Glyph tone={tone} />
      <span className="sr-only">{TONE_WORD[tone]}. </span>
      <span className={styles.text}>
        <span className={styles.titleLine}>
          <span className={styles.title}>{title}</span>
          {titleTag}
        </span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
      <span className={styles.meta}>
        {ms !== null ? <span className={styles.ms}>{formatMs(ms)}</span> : null}
        {link ? (
          <span className={styles.chip}>
            {link.kind}
            <ExternalLink size={12} aria-hidden="true" />
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <div className={`${styles.row} ${spanLink ? styles.rowWithSpan : ''} ${styles[`tone_${tone}`]}`}>
      {link ? (
        <a
          className={styles.main}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          title={link.label}
          aria-label={`${label}. ${link.label}. Opens in a new tab.`}
        >
          {body}
        </a>
      ) : (
        <div className={styles.main}>{body}</div>
      )}
      {spanLink ? (
        spanReady ? (
          <a
            className={styles.spanAction}
            href={spanLink.url}
            target="_blank"
            rel="noopener noreferrer"
            title={spanLink.label}
            aria-label={`${spanLink.label}, opens in a new tab`}
          >
            <span>Trace</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : (
          <button
            type="button"
            className={`${styles.spanAction} ${styles.spanDisabled}`}
            aria-disabled="true"
            title="Available once the turn has been written to the trace"
            onClick={(event) => event.preventDefault()}
          >
            <span>Trace</span>
          </button>
        )
      ) : null}
      {expandable ? (
        <button
          type="button"
          className={styles.chevronButton}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={`${open ? 'Hide' : 'Show'} details for ${label}`}
          onClick={() => setOpen((value) => !value)}
        >
          <ChevronDown size={16} aria-hidden="true" className={open ? styles.chevronOpen : undefined} />
        </button>
      ) : (
        <span className={styles.chevronSpace} aria-hidden="true" />
      )}
      {badges ? <div className={styles.badges}>{badges}</div> : null}
      {preview ? <div className={styles.inlinePreview}>{preview}</div> : null}
      {expandable ? (
        <div id={bodyId} className={styles.details} hidden={!open}>
          {details}
        </div>
      ) : null}
    </div>
  );
}
