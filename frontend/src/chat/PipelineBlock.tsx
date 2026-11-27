import { useId, useState, type CSSProperties } from 'react';
import { ChevronDown } from 'lucide-react';
import dbxMark from '../assets/databricks-mark.svg';
import { useApp } from '../app/AppContext';
import { formatSeconds } from '../lib/format';
import { diffLines } from '../lib/lineDiff';
import type { DiffChange } from '../types';
import { pipelineRows, type PipelineRowView } from './activity';
import type { PipelineItem } from './chatState';
import { RowShell } from './RowShell';
import styles from './activity.module.css';

function ChangeDetail({ change }: { change: DiffChange }) {
  const lines = diffLines(change.before?.content, change.after?.content);
  return (
    <div>
      <p className={styles.label}>{change.path}</p>
      <div className={styles.diff} role="region" aria-label={`Change to ${change.path}`} tabIndex={0}>
        {lines.map((line, index) =>
          line.kind === 'removed' ? (
            <del key={index}>{line.text}</del>
          ) : line.kind === 'added' ? (
            <ins key={index}>{line.text}</ins>
          ) : (
            <span key={index}>{line.text}</span>
          ),
        )}
      </div>
    </div>
  );
}

function PipeRow({ row }: { row: PipelineRowView }) {
  const titleTag = row.taskKey ? <code className={styles.toolName}>{row.taskKey}</code> : null;
  return (
    <RowShell
      tone={row.tone}
      label={row.title}
      title={row.title}
      titleTag={titleTag}
      detail={row.detail}
      ms={row.ms}
      link={row.link}
      details={row.change ? <ChangeDetail change={row.change} /> : null}
    />
  );
}

/**
 * "Background memory pipeline" in the chat. The run itself comes from the shared pipeline status, which the
 * app polls every 6 seconds while a run is in flight. A run that refused to start shows the server's message.
 */
export function PipelineBlock({ item, persona }: { item: PipelineItem; persona: string }) {
  const { dream, dreamElapsedS, links } = useApp();
  const rows = pipelineRows(dream, item.runName, item.result, persona, item.error, links.memory_store ?? null, links.pipeline ?? null);
  const running = item.error === null && item.result === null;
  const [open, setOpen] = useState(true);
  const regionId = useId();

  let summary: string;
  if (item.error !== null) summary = 'Not started';
  else if (running) summary = `${formatSeconds(dreamElapsedS * 1000)} running`;
  else if (item.result === 'SUCCEEDED') summary = `Finished in ${formatSeconds(dreamElapsedS * 1000)}`;
  else summary = `Ended as ${(item.result ?? '').toLowerCase()}`;

  return (
    <section className={styles.block} aria-label="Background memory pipeline" data-turn-top data-turn-pin>
      <button
        type="button"
        className={styles.blockHead}
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((value) => !value)}
      >
        <img src={dbxMark} alt="" width={16} height={16} className={styles.mark} />
        <span className={styles.blockTitle}>Background memory pipeline</span>
        <span className={styles.blockSummary}>{summary}</span>
        <ChevronDown size={16} aria-hidden="true" className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>
      <div id={regionId} hidden={!open}>
        <ol className={styles.rows}>
          {rows.map((row, index) => (
            <li key={row.key} style={{ '--i': index } as CSSProperties}>
              <PipeRow row={row} />
            </li>
          ))}
        </ol>
        {running ? (
          <div className={styles.working} role="status">
            <span className={styles.spin} aria-hidden="true" />
            <span>{item.runName === null ? 'Starting the job' : 'Working through the run'}…</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
