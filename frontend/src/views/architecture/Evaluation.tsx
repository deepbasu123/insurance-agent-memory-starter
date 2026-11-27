import { InlineError } from '../../components/ui/InlineError';
import { Skeleton } from '../../components/ui/Skeleton';
import type { EvaluationSummary } from '../../types';
import styles from './architecture.module.css';

function fraction(passed: number, total: number, rate: number): number {
  if (total > 0) return passed / total;
  return rate <= 1 ? rate : rate / 100;
}

export interface EvaluationProps {
  data: EvaluationSummary | null;
  error: string | null;
  onRetry: () => void;
}

/** Quality results from the MLflow evaluation runs. Shows the detail text while no run exists yet. */
export function Evaluation({ data, error, onRetry }: EvaluationProps) {
  if (error) {
    return <InlineError title="The evaluation did not load" message={error} onRetry={onRetry} />;
  }
  if (!data) {
    return <Skeleton lines={4} label="Loading the evaluation" />;
  }
  if (!data.available || data.runs.length === 0) {
    return (
      <div className={styles.deployed}>
        <p className={styles.body}>{data.detail ?? 'No evaluation runs yet.'}</p>
        {data.experiment_url ? (
          <a href={data.experiment_url} target="_blank" rel="noopener noreferrer" aria-label="The MLflow experiment, opens in a new tab">
            Open the experiment in MLflow
          </a>
        ) : null}
      </div>
    );
  }
  return (
    <div className={styles.deployed}>
      <p className={styles.sub}>
        {data.dataset ? `Dataset ${data.dataset.name}, ${data.dataset.rows} rows. ` : ''}
        Each bar is the share of rows that passed a check in that run.
      </p>
      <ul className={styles.evalRuns}>
        {data.runs.map((run) => (
          <li key={run.run_id} className={styles.evalRun}>
            <div className={styles.evalHead}>
              <a href={run.url} target="_blank" rel="noopener noreferrer" aria-label={`${run.label}, opens the run in MLflow in a new tab`}>
                {run.label}
              </a>
              <span>{run.model ?? 'Model not reported'}</span>
              <span>{run.rows !== null ? `${run.rows} rows` : 'Rows not reported'}</span>
              {run.memory !== null ? <span>{run.memory ? 'Memory on' : 'Memory off'}</span> : null}
            </div>
            {run.metrics.map((metric) => {
              const share = fraction(metric.passed, metric.total, metric.rate);
              const percent = Math.round(Math.min(1, Math.max(0, share)) * 100);
              return (
                <div key={metric.name} className={styles.metric}>
                  <span>{metric.label}</span>
                  <div className={styles.bar} role="img" aria-label={`${metric.label}: ${metric.passed} of ${metric.total} passed, ${percent} percent`}>
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <span className={styles.count}>
                    {metric.passed} of {metric.total}{metric.errors ? ` · ${metric.errors} ${metric.errors === 1 ? 'error' : 'errors'}` : ''}
                  </span>
                </div>
              );
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
