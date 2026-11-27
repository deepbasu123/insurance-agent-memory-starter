import { ExternalLink } from 'lucide-react';
import { useApp } from '../app/AppContext';
import styles from './rail.module.css';

/** The workspace pages, in the order the presenter walks them. Only the links the backend sent are shown. */
const ORDER = [
  'traces',
  'evaluation',
  'memory_store',
  'session_store',
  'gateway',
  'model_service',
  'catalogue',
  'pipeline',
  'app',
] as const;

const LABELS: Record<string, string> = { traces: 'Traces', evaluation: 'Evaluation runs', memory_store: 'Memory database', session_store: 'Session database', gateway: 'Unity Gateway', model_service: 'Model service', catalogue: 'Product catalogue', pipeline: 'Memory pipeline', app: 'App' };

export interface OpenSectionProps {
  sessionCount: number;
  onRaw: () => void;
}

export function OpenSection({ sessionCount, onRaw }: OpenSectionProps) {
  const { links } = useApp();
  const items = ORDER.flatMap((key) => {
    const link = links[key];
    return link ? [{ key, link }] : [];
  });
  return (
    <section className={styles.section} aria-labelledby="open-title">
      <header className={styles.sectionHead}>
        <h3 id="open-title" className={styles.sectionTitle}>
          Open in Databricks
        </h3>
      </header>
      {items.length > 0 ? (
        <ul className={styles.linkList}>
          {items.map(({ key, link }) => (
            <li key={key}>
              <a
                className={styles.linkItem}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${link.label}, ${link.kind}, opens in a new tab`}
              >
                <span className={styles.linkLabel} title={link.label}>{LABELS[key] ?? link.label}</span>
                <span className={styles.kind}>
                  {link.kind}
                  <ExternalLink size={12} aria-hidden="true" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.lead}>No workspace links were sent by the backend.</p>
      )}
      {links.memory_store ? (
        <details className={styles.reason}><summary>Finding the memory tables</summary><p>
          Lakebase opens on the public schema the first time. Choose the schema memory, then a table: memory_entries
          for memory, dreamer_runs for pipeline runs. The browser keeps the choice.
        </p></details>
      ) : null}
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRaw}>
        Raw conversations ({sessionCount})
      </button>
    </section>
  );
}
