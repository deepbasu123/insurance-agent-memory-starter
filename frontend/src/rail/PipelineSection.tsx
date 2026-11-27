import { ExternalLink } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { orderedTasks } from '../chat/activity';
import { useChat } from '../chat/ChatContext';
import { formatSeconds, formatInt, relativeTime } from '../lib/format';
import type { PipelineRunStats } from '../types';
import styles from './rail.module.css';

const STATE_WORD: Record<string, string> = { SUCCEEDED: 'Succeeded', RUNNING: 'Running', FAILED: 'Failed' };

function count(stats: PipelineRunStats | undefined, key: string): number {
  const value = Number(stats?.[key] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export interface PipelineSectionProps {
  persona: string;
  firstName: string;
}

/**
 * The background memory pipeline, compact. A run started from the chat or from here shows as an inline block
 * in the conversation, which is where the step-by-step progress lives.
 */
export function PipelineSection({ persona, firstName }: PipelineSectionProps) {
  const { dream, dreamRunning, dreamElapsedS, dreamError, links } = useApp();
  const runRecords = links.pipeline ?? null;
  const { startPipeline } = useChat();
  const available = dream?.available === true;
  const last = dream?.current ?? dream?.runs[0] ?? null;
  const job = dream?.job ?? null;
  const change = dream?.diff?.[persona] ?? null;
  const changeTally = change
    ? `${change.filter((item) => item.op === 'created').length} created, ${change.filter((item) => item.op === 'updated').length} updated, ${change.filter((item) => item.op === 'deleted').length} deleted`
    : null;

  return (
    <section id="pipeline-section" className={styles.section} aria-labelledby="pipeline-title">
      <header className={styles.sectionHead}>
        <h3 id="pipeline-title" className={styles.sectionTitle}>
          Background memory pipeline
        </h3>
      </header>
      <p className={styles.lead}>
        Each run reads the shoppers&apos; new conversations, keeps what is durable and tidies the memory files. It runs as a
        serverless job and takes about 2 minutes.
      </p>
      {dreamError ? (
        <p className={styles.errorText} role="alert">
          {dreamError}
        </p>
      ) : null}

      {last ? (
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>Last run</dt>
            <dd>{STATE_WORD[last.state] ?? last.state}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Started</dt>
            <dd>{relativeTime(last.create_time)}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Sessions read</dt>
            <dd>{formatInt(count(last.stats, 'sessions_read'))}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Entries added</dt>
            <dd>{formatInt(count(last.stats, 'entries_added'))}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Entries updated</dt>
            <dd>{formatInt(count(last.stats, 'entries_updated'))}</dd>
          </div>
        </dl>
      ) : (
        <p className={styles.lead}>{dream === null ? 'Loading the pipeline status.' : 'No run yet.'}</p>
      )}

      {dreamRunning ? <p className={styles.lead}>Running for {formatSeconds(dreamElapsedS * 1000)}.</p> : null}
      {dreamRunning && job && job.tasks.length > 0 ? (
        <ul className={styles.taskList} aria-label="Job tasks">
          {orderedTasks(job.tasks).map((task) => (
            <li key={task.task_key}>
              <span className={styles.taskKey}>{task.task_key}</span>
              <span>{task.result_state ?? task.life_cycle_state ?? 'pending'}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className={styles.headActions} style={{ marginLeft: 0 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={!available || dreamRunning || dream === null}
          onClick={() => void startPipeline(persona)}
        >
          {dreamRunning ? 'Running' : 'Run it now'}
        </button>
        {runRecords ? (
          <a
            className="btn btn-ghost btn-sm"
            href={runRecords.url}
            target="_blank"
            rel="noopener noreferrer"
            title={runRecords.label}
            aria-label={`${runRecords.label}, opens in a new tab`}
          >
            Run records
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : null}
      </div>
      {dream !== null && !available ? (
        <p className={styles.reason}>
          Runs start from the deployed app. The pipeline belongs to the app&apos;s identity, so this view shows the status only.
        </p>
      ) : null}
      {changeTally ? (
        <p className={styles.lead}>
          {firstName}&apos;s memory in the last run: {changeTally}.
        </p>
      ) : null}
    </section>
  );
}
