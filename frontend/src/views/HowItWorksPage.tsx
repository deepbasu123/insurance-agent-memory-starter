import { useEffect, useState } from 'react';
import coverLogo from '../assets/insurance-memory-logo.svg';
import { api, errorMessage } from '../api';
import { useChat } from '../chat/ChatContext';
import { InlineError } from '../components/ui/InlineError';
import { Skeleton } from '../components/ui/Skeleton';
import type { Architecture, EvaluationSummary } from '../types';
import { ArchDiagram } from './architecture/ArchDiagram';
import { DeployedList } from './architecture/DeployedList';
import { Evaluation } from './architecture/Evaluation';
import { DreamSteps, ResearchPanel, SourcesList, WhyCards } from './architecture/Sections';
import styles from './architecture/architecture.module.css';

/** The platform story: the live diagram, the evaluation, what is deployed, the design rationale and the research. */
export function HowItWorksPage() {
  const { model } = useChat();
  const [data, setData] = useState<Architecture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [evaluation, setEvaluation] = useState<EvaluationSummary | null>(null);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [evaluationAttempt, setEvaluationAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api
      .architecture(model, controller.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [model, attempt]);

  // The evaluation can answer "not available yet" just after the backend starts. Ask once more, a few seconds later.
  useEffect(() => {
    if (evaluation === null || evaluation.available || evaluationAttempt !== 0) return undefined;
    const timer = window.setTimeout(() => setEvaluationAttempt(1), 4000);
    return () => window.clearTimeout(timer);
  }, [evaluation, evaluationAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    setEvaluationError(null);
    api
      .evaluation(controller.signal)
      .then(setEvaluation)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setEvaluationError(errorMessage(err));
      });
    return () => controller.abort();
  }, [evaluationAttempt]);

  return (
    <div className={`dbx-light ${styles.page}`}>
      <header className={styles.intro}>
        <div className={styles.brandRow}>
          <img src={coverLogo} alt="Insurance Memory" />
          <span>Assistant memory demo</span>
        </div>
        <h1 className={styles.title}>How it works</h1>
        <p className={styles.lead}>What runs where. Every part below is live in your workspace and links to its page.</p>
      </header>

      {error ? (
        <div className={styles.intro}>
          <InlineError title="The live inventory did not load" message={error} onRetry={() => setAttempt((count) => count + 1)} />
        </div>
      ) : null}

      <section className={styles.panel} aria-labelledby="diagram-heading">
        <h2 id="diagram-heading" className={styles.h2}>
          How the parts connect
        </h2>
        {data ? <ArchDiagram resources={data.resources} /> : error ? null : <Skeleton lines={6} label="Loading the diagram" />}
      </section>

      <section className={styles.panel} aria-labelledby="evaluation-heading">
        <h2 id="evaluation-heading" className={styles.h2}>
          Evaluation: with memory, without it, and with a smaller model
        </h2>
        <p className={styles.sub}>
          Optional evaluation runs appear here when recorded in the configured MLflow experiment. Compare recall and answer quality across models and memory settings before extending this demo. This starter includes no measured results from another environment.
        </p>
        <Evaluation data={evaluation} error={evaluationError} onRetry={() => setEvaluationAttempt((count) => count + 1)} />
      </section>

      <section className={styles.panel} aria-labelledby="deployed-heading">
        <h2 id="deployed-heading" className={styles.h2}>
          What is deployed
        </h2>
        {data ? (
          <DeployedList resources={data.resources} workspaceHost={data.workspace_host} />
        ) : error ? null : (
          <Skeleton lines={8} label="Loading the deployed resources" />
        )}
      </section>

      <DreamSteps />
      <WhyCards />
      <ResearchPanel />
      <SourcesList />
    </div>
  );
}
