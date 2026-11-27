import { useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, Check, ChevronDown, Minus, X } from 'lucide-react';
import dbxMark from '../assets/databricks-mark.svg';
import { formatSeconds } from '../lib/format';
import { diffLines } from '../lib/lineDiff';
import { buildRows, expectedNext, summarise, type ActivityRow, type CheckView } from './activity';
import type { TurnState } from './chatState';
import { RowShell } from './RowShell';
import styles from './activity.module.css';

/** The running clock. It reads the time itself, so only this small part re-renders. */
export function Clock({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  return <span className="tabnum">{formatSeconds(Math.max(0, now - startedAt))}</span>;
}

const CHECK_WORD: Record<CheckView['state'], string> = {
  error: 'Could not be checked',
  pass: 'Passed',
  fail: 'Failed',
  na: 'Not applicable',
  running: 'Checking',
};

/** Short chip labels, so the three checks sit on one line. The full label stays in the expanded detail. */
const CHECK_SHORT: Record<string, string> = {
  no_repeat_questions: 'No repeat questions',
};

/** Each quality check as a chip. Colour is not the only signal: the chip also says what the state is. */
export function CheckBadges({ checks }: { checks: CheckView[] }) {
  if (checks.length === 0) return null;
  return (
    <ul className={styles.checks} aria-label="Quality checks">
      {checks.map((check) => {
        const cls =
          check.state === 'pass'
            ? styles.checkPass
            : check.state === 'fail'
              ? styles.checkFail
              : check.state === 'error'
                ? styles.checkError
                : check.state === 'na'
                ? styles.checkNa
                : styles.checkRunning;
        return (
          <li key={check.name} className={`${styles.check} ${cls}`} title={`${check.label}: ${CHECK_WORD[check.state]}`}>
            {check.state === 'running' ? (
              <span className={styles.spin} aria-hidden="true" />
            ) : check.state === 'pass' ? (
              <Check size={13} strokeWidth={3} aria-hidden="true" />
            ) : check.state === 'fail' ? (
              <X size={13} strokeWidth={3} aria-hidden="true" />
            ) : check.state === 'error' ? (
              <AlertTriangle size={13} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Minus size={13} strokeWidth={2.5} aria-hidden="true" />
            )}
            <span>{CHECK_SHORT[check.name] ?? check.label}</span>
            {check.state === 'pass' || check.state === 'running' ? (
              <span className="sr-only">{CHECK_WORD[check.state]}</span>
            ) : (
              <span className={styles.checkState}>{CHECK_WORD[check.state]}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function rowDetails(row: ActivityRow): ReactNode {
  const parts: ReactNode[] = [];
  if (row.entries.length > 0) {
    parts.push(
      <dl key="entries" className={styles.dl}>
        {row.entries.map((entry) => (
          <div key={entry.path} className={styles.dlGroup}>
            <dt>{entry.path}</dt>
            <dd>
              {entry.description ?? ''}
              {entry.score !== null ? ` (score ${entry.score.toFixed(2)})` : ''}
            </dd>
          </div>
        ))}
      </dl>,
    );
  }
  if (row.paths.length > 0 && row.kind !== 'recall') {
    parts.push(
      <ul key="paths" className={styles.pathList} aria-label="Memory paths">
        {row.paths.map((path) => (
          <li key={path}>{path}</li>
        ))}
      </ul>,
    );
  }
  if (row.tool) {
    parts.push(
      <div key="tool" className={styles.dl}>
        <p className={styles.label}>Arguments</p>
        <pre className={styles.code}>{JSON.stringify(row.tool.args, null, 2)}</pre>
        {row.tool.summary ? <p>{row.tool.summary}</p> : null}
      </div>,
    );
  }
  if (row.model) {
    parts.push(
      <dl key="model" className={styles.dl}>
        <dt>Model</dt>
        <dd>{row.model.id ?? 'not reported'}</dd>
        <dt>Tokens in</dt>
        <dd>{row.model.input.toLocaleString('en-AU')}</dd>
        <dt>Tokens out</dt>
        <dd>{row.model.output.toLocaleString('en-AU')}</dd>
        <dt>Tool calls</dt>
        <dd>{row.model.toolCalls}</dd>
      </dl>,
    );
  }
  for (const [index, change] of row.memory.entries()) {
    const lines = diffLines(change.before?.content, change.after?.content);
    parts.push(
      <div key={`memory-${index}`}>
        <p className={styles.label}>{change.path}</p>
        <div className={styles.diff} role="region" aria-label={`Change to ${change.path}`} tabIndex={0}>
          {lines.map((line, lineIndex) =>
            line.kind === 'removed' ? (
              <del key={lineIndex}>{line.text}</del>
            ) : line.kind === 'added' ? (
              <ins key={lineIndex}>{line.text}</ins>
            ) : (
              <span key={lineIndex}>{line.text}</span>
            ),
          )}
        </div>
      </div>,
    );
  }
  if (row.kind === 'quality' && row.checks.some((check) => check.rationale || check.value)) {
    parts.push(
      <ul key="rationale" className={styles.dl}>
        {row.checks.map((check) => (
          <li key={check.name}>
            <p className={styles.label}>
              {check.label}
              {check.ms !== null ? ` · ${formatSeconds(check.ms)}` : ''}
            </p>
            <p>{check.rationale ?? 'No rationale yet.'}</p>
            {check.logged === true ? <p className={styles.label}>Written to the trace</p> : check.logged === false ? <p className={styles.label}>Not written to the trace</p> : null}
          </li>
        ))}
      </ul>,
    );
  }
  return parts.length > 0 ? <>{parts}</> : null;
}

function RowView({ row, spanReady }: { row: ActivityRow; spanReady: boolean }) {
  const shortTitles: Partial<Record<ActivityRow['kind'], string>> = {
    history: 'Session loaded', index: 'Memory index loaded', recall: 'Memory recalled',
    log: 'Session saved', trace: 'Trace recorded',
  };
  const title = row.tool ? <code className={styles.toolLabel}>{row.tool.name}</code> : row.model ? `Model call ${row.model.n}` : shortTitles[row.kind] ?? row.title;
  const badges = row.kind === 'quality' ? <CheckBadges checks={row.checks} /> : null;
  return (
    <RowShell
      tone={row.tone}
      label={row.title}
      title={title}
      detail={row.detail}
      badges={badges}
      ms={row.ms}
      link={row.link}
      spanLink={row.spanLink}
      spanReady={spanReady}
      details={rowDetails(row)}
      preview={row.memory.length > 0 ? row.memory.map((change, index) => {
        const lines = diffLines(change.before?.content, change.after?.content).filter((line) => line.kind !== 'same');
        return <div className={styles.memoryPreview} key={`${change.path}-${index}`}><p>{change.path}</p><div className={styles.diff}>{lines.map((line, i) => line.kind === 'removed' ? <del key={i}>− {line.text}</del> : <ins key={i}>+ {line.text}</ins>)}</div></div>;
      }) : null}
    />
  );
}

export interface ActivityBlockProps {
  turn: TurnState;
  /** The latest exchange stays open after it finishes. Older finished blocks collapse to their summary. */
  isLatest: boolean;
}

/** The "Behind the scenes" block for one turn: every step as a row, live, then the summary once it finishes. */
export function ActivityBlock({ turn, isLatest }: ActivityBlockProps) {
  const rows = useMemo(() => buildRows(turn.events, turn.memory, turn.streamEnded), [turn.events, turn.memory, turn.streamEnded]);
  const running = turn.status === 'running';
  const summary = summarise(rows, turn);
  const [override, setOverride] = useState<boolean | null>(null);
  const collapsed = override ?? (!running && !isLatest);
  const regionId = useId();
  const last = rows[rows.length - 1];

  return (
    <section className={styles.block} aria-label="Behind the scenes" data-turn-pin>
      <button
        type="button"
        className={styles.blockHead}
        aria-expanded={!collapsed}
        aria-controls={regionId}
        onClick={() => setOverride(!collapsed)}
      >
        <img src={dbxMark} alt="" width={16} height={16} className={styles.mark} />
        <span className={styles.blockTitle}>Behind the scenes</span>
        <span className={styles.blockSummary}>{running ? <>{<Clock startedAt={turn.startedAt} />} running</> : summary.text}</span>
        <ChevronDown size={16} aria-hidden="true" className={`${styles.chevron} ${collapsed ? '' : styles.chevronOpen}`} />
      </button>
      <div id={regionId} hidden={collapsed}>
        <ol className={styles.rows}>
          {rows.map((row, index) => (
            <li key={row.key} style={{ '--i': index } as CSSProperties}>
              <RowView row={row} spanReady={turn.status === 'done' && turn.streamEnded} />
            </li>
          ))}
        </ol>
        {running ? (
          <div className={styles.working} data-follow-anchor>
            <span className={styles.spin} aria-hidden="true" />
            <span>{expectedNext(turn.events, turn.memory)}…</span>
          </div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {last ? last.title : ''}
      </p>
    </section>
  );
}
