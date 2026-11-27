import type { GuideStep } from '../types';
import styles from './assistant.module.css';

export interface GuideStripProps {
  steps: GuideStep[];
  index: number;
  collapsed: boolean;
  bts: boolean;
  canRun: boolean;
  runHint: string | null;
  personaName: (id: string) => string;
  lastWatch: string | null;
  onRun: () => void;
  onJump: (index: number) => void;
  onCollapse: (value: boolean) => void;
  onRestart: () => void;
}

/**
 * The presenter's guide, in the dock above the composer. One row of controls, and the presenter's line on a second
 * row that wraps. It is presenter tooling, so it stays neutral on either skin.
 * Hidden entirely when it is collapsed and Behind the scenes is off.
 */
export function GuideStrip({
  steps,
  index,
  collapsed,
  bts,
  canRun,
  runHint,
  personaName,
  lastWatch,
  onRun,
  onJump,
  onCollapse,
  onRestart,
}: GuideStripProps) {
  if (steps.length === 0) return null;
  const complete = index >= steps.length;

  if (collapsed) {
    if (!bts) return null;
    return (
      <div className={styles.guideCollapsed}>
        <span>Presenter guide: {complete ? 'complete' : `step ${index + 1} of ${steps.length}`}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onCollapse(false)}>
          Show guide
        </button>
      </div>
    );
  }

  if (complete) {
    return (
      <section className={styles.guide} aria-label="Presenter guide">
        <div className={styles.guideBar}>
          <span className={styles.guideStep}>Story complete</span>
          <span className={styles.guideWho}>All {steps.length} steps have run.</span>
          <div className={styles.guideActions}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRestart}>
              Start again
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCollapse(true)}>
              Hide
            </button>
          </div>
        </div>
      </section>
    );
  }

  const step = steps[index];
  const storySteps = steps.filter(item => item.chapter);
  const chapterIndex = storySteps.findIndex(item => item.id === step.id);
  return (
    <section className={styles.guide} aria-label="Presenter guide">
      <div className={styles.guideBar}>
        <span className={styles.guideStep}>
          {chapterIndex >= 0 ? `Story ${chapterIndex + 1} of ${storySteps.length}` : `Explore ${index + 1} of ${steps.length}`}
        </span>
        <span className={styles.guideWho}>{personaName(step.persona)}</span>
        <span className={styles.guideTitle}>{step.title}</span>
        <div className={styles.guideActions}>
          <details className={styles.guideMenu}>
            <summary>All steps</summary>
            <ol className={styles.guideSteps}>
              {steps.map((item, position) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={position < index ? styles.done : undefined}
                    aria-current={position === index ? 'step' : undefined}
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      onJump(position);
                    }}
                  >
                    {position + 1}. {item.title}
                  </button>
                </li>
              ))}
            </ol>
          </details>
          <button type="button" className="btn btn-primary btn-sm" disabled={!canRun} title={runHint ?? undefined} onClick={onRun}>
            {step.button_label ?? 'Run this step'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCollapse(true)}>
            Hide
          </button>
        </div>
      </div>
      <p className={styles.say}>{step.say}</p>
      {lastWatch ? (
        <p className={styles.watchNote}>
          <strong>What to point at:</strong> {lastWatch}
        </p>
      ) : null}
    </section>
  );
}
