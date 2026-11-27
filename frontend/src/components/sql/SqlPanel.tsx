import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { api, errorMessage } from '../../api';
import { formatInt } from '../../lib/format';
import type { SqlQueryDescriptor, SqlResult } from '../../types';
import { InlineError } from '../ui/InlineError';
import { Spinner } from '../ui/Spinner';
import styles from './sql.module.css';

export interface SqlPanelProps {
  queries: SqlQueryDescriptor[];
  /** Persona id used for queries that need a shopper. */
  persona: string;
  personaLabel: string;
  initialQueryId?: string;
  variant?: 'sheet' | 'inline';
}

interface View {
  key: string;
  result?: SqlResult;
  error?: string;
}

/** Live, read-only SQL against the Lakebase databases behind the stores. Tabs pick a query. */
export function SqlPanel({ queries, persona, personaLabel, initialQueryId, variant = 'sheet' }: SqlPanelProps) {
  const [selected, setSelected] = useState<string>(() => initialQueryId ?? queries[0]?.id ?? '');
  const [view, setView] = useState<View | null>(null);
  const [copied, setCopied] = useState(false);
  const cache = useRef(new Map<string, SqlResult>());

  const descriptor = queries.find((item) => item.id === selected) ?? queries[0];
  const key = descriptor ? `${descriptor.id}|${descriptor.needs_actor ? persona : '-'}` : '';

  useEffect(() => {
    if (!descriptor) return undefined;
    const cached = cache.current.get(key);
    if (cached) {
      setView({ key, result: cached });
      return undefined;
    }
    const controller = new AbortController();
    api
      .sql(descriptor.id, persona, controller.signal)
      .then((result) => {
        cache.current.set(key, result);
        setView({ key, result });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setView({ key, error: errorMessage(err) });
      });
    return () => controller.abort();
    // The key already captures the query and the shopper, so it is the only dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = view && view.key === key ? view : null;
  const result = current?.result;

  const copySql = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={`${styles.root} ${variant === 'inline' ? styles.inline : ''}`}>
      <div className={styles.tabs} role="group" aria-label="Queries">
        {queries.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === descriptor?.id}
            className={`${styles.tab} ${item.id === descriptor?.id ? styles.tabOn : ''}`}
            onClick={() => setSelected(item.id)}
          >
            {item.title}
          </button>
        ))}
      </div>

      <p className={styles.caption}>Run live against Postgres in the Lakebase project that backs the stores. Read only.</p>

      {current?.error ? <InlineError title="The query did not run" message={current.error} /> : null}

      {!current ? (
        <p className={styles.loading} role="status">
          <Spinner />
          Running the query
        </p>
      ) : null}

      {result ? (
        <>
          <div className={styles.meta}>
            <span>
              Database <code>{result.database ?? 'n/a'}</code>
            </span>
            <span>
              Project <code>{result.project ?? 'n/a'}</code>
            </span>
            <span>
              Run time <strong className="tabnum">{result.ms !== null ? `${result.ms} ms` : 'n/a'}</strong>
            </span>
            <span>
              Rows <strong className="tabnum">{formatInt(result.rows.length)}</strong>
            </span>
            {descriptor?.needs_actor ? (
              <span>
                Shopper <code>{personaLabel}</code>
              </span>
            ) : null}
          </div>

          <div className={styles.sqlBlock}>
            <pre className={styles.sql}>
              <code>{result.sql}</code>
            </pre>
            <button type="button" className={`btn btn-secondary btn-sm ${styles.copy}`} onClick={copySql}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy SQL'}
            </button>
          </div>

          {result.error ? (
            <InlineError title="The query did not run" message={result.error} />
          ) : (
            <div className={styles.gridWrap} role="region" aria-label="Query results" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {result.columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(1, result.columns.length)} className={styles.empty}>
                        No rows.
                      </td>
                    </tr>
                  ) : (
                    result.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className={typeof cell === 'number' ? styles.num : undefined}>
                            {cell === null ? <span className={styles.null}>null</span> : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
