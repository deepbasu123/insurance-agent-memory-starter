import { DREAM_STEPS, PREVIEW_NOTE, RESEARCH, SOURCES, WHY_CARDS, WHY_HEADING, WHY_SUBLINE } from '../../content';
import styles from './architecture.module.css';

/** The documented pipeline stages, plus this app's configuration. The chat shows the live steps; this is the design. */
export function DreamSteps() {
  return (
    <section className={styles.panel} aria-labelledby="dream-heading">
      <h2 id="dream-heading" className={styles.h2}>
        Dreaming, step by step
      </h2>
      <ol className={styles.steps}>
        {DREAM_STEPS.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
    </section>
  );
}

/** Six properties of the design, each with a pointer to where it shows in this app. */
export function WhyCards() {
  return (
    <section className={styles.panel} aria-labelledby="why-heading">
      <h2 id="why-heading" className={styles.h2}>
        {WHY_HEADING}
      </h2>
      <p className={styles.sub}>{WHY_SUBLINE}</p>
      <div className={styles.cards}>
        {WHY_CARDS.map((card) => (
          <article key={card.title} className={styles.whyCard}>
            <h3 className={styles.h3}>{card.title}</h3>
            <p className={styles.body}>{card.body}</p>
            <p className={styles.see}>
              <span className={styles.seeLabel}>See it:</span> {card.see}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

/** The published results, the preview status and cost note, and the caveat that they are not measured here. */
export function ResearchPanel() {
  return (
    <section className={styles.panel} aria-labelledby="research-heading">
      <h2 id="research-heading" className={styles.h2}>
        The research behind it
      </h2>
      <p className={styles.sub}>{RESEARCH.label}</p>
      <div className={styles.cards}>
        {RESEARCH.results.map((result) => (
          <article key={result.id} className={styles.resultCard}>
            <h3 className={styles.h3}>{result.heading}</h3>
            <p className={styles.headline}>{result.headline}</p>
            <p className={styles.headlineLabel}>{result.headlineLabel}</p>
            <ul className={styles.facts}>
              {result.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className={styles.caveat}>{RESEARCH.caveat}</p>
      <p className={styles.note}>{PREVIEW_NOTE.text}</p>
      <p>
        <a href={PREVIEW_NOTE.link.href} target="_blank" rel="noopener noreferrer" aria-label={`${PREVIEW_NOTE.link.label}, opens in a new tab`}>
          {PREVIEW_NOTE.link.label}
        </a>
      </p>
    </section>
  );
}

/** Every source the page relies on, in a new tab each. */
export function SourcesList() {
  return (
    <section className={styles.panel} aria-labelledby="sources-heading">
      <h2 id="sources-heading" className={styles.h2}>
        Sources
      </h2>
      <ul className={styles.sources}>
        {SOURCES.map((source) => (
          <li key={source.href}>
            <a href={source.href} target="_blank" rel="noopener noreferrer" aria-label={`${source.label}, opens in a new tab`}>
              {source.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
