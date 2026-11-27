import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatDateTime } from '../../lib/format';
import type { SessionDetail, SessionItem, SessionSummary } from '../../types';
import { InlineError } from '../ui/InlineError';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import styles from './memory.module.css';

export interface SessionSheetProps {
  persona: string;
  session: SessionSummary | null;
  onClose: () => void;
}

/** The text of a message: a string, or a list of typed parts. Anything else is shown as JSON. */
function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part: unknown) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) return String((part as { text: unknown }).text);
        return JSON.stringify(part);
      })
      .join('\n');
  }
  return content === null || content === undefined ? '' : JSON.stringify(content, null, 2);
}

/** JSON strings are pretty printed so they read easily. The content is unchanged. */
function prettyJson(value: unknown): string {
  if (typeof value !== 'string') return value === null || value === undefined ? '' : JSON.stringify(value, null, 2);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

function describeItem(item: SessionItem): { label: string; tag: string; who: string; text: string; mono: boolean } {
  const data = item.data;
  const type = data.type ?? 'unknown';
  if (type === 'message') {
    return {
      label: 'Message',
      tag: data.role === 'assistant' ? 'tag-navy' : 'tag-blue',
      who: data.role ?? 'message',
      text: contentText(data.content),
      mono: false,
    };
  }
  if (type === 'function_call') {
    return { label: 'Tool call', tag: 'tag-muted', who: data.name ?? 'tool', text: prettyJson(data.arguments), mono: true };
  }
  if (type === 'function_call_output') {
    return { label: 'Tool result', tag: 'tag-muted', who: data.call_id ?? 'output', text: prettyJson(data.output), mono: true };
  }
  return { label: type, tag: 'tag-muted', who: '', text: prettyJson(data), mono: true };
}

/** Raw items of one conversation, in store order. Read only. */
export function SessionSheet({ persona, session, onClose }: SessionSheetProps) {
  const [loaded, setLoaded] = useState<{ id: string; detail: SessionDetail | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!session) return undefined;
    const controller = new AbortController();
    api
      .session(persona, session.session_id, controller.signal)
      .then((detail) => setLoaded({ id: session.session_id, detail, error: null }))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoaded({ id: session.session_id, detail: null, error: errorMessage(err) });
      });
    return () => controller.abort();
  }, [persona, session]);

  const current = session && loaded && loaded.id === session.session_id ? loaded : null;

  return (
    <Sheet
      open={session !== null}
      onClose={onClose}
      title={session?.title ?? 'Conversation'}
      subtitle="Items cannot be edited once appended. The pipeline reads the messages in here."
      side="right"
      theme="dbx-light"
    >
      {session ? (
        <>
          <div className={styles.sessionMeta}>
            <span className="tag tag-muted">{session.kind === 'seeded' ? 'Seeded history' : 'Live chat'}</span>
            <span>Started {formatDateTime(session.create_time)}</span>
            <span className="mono">{session.session_id}</span>
          </div>
          {current?.error ? <InlineError title="The conversation did not load" message={current.error} /> : null}
          {!current ? <Skeleton lines={5} label="Loading the conversation" /> : null}
          {current?.detail ? (
            current.detail.items.length === 0 ? (
              <p className={styles.loadingRow}>This conversation has no items.</p>
            ) : (
              <ol className={styles.items} aria-label="Conversation items in store order">
                {current.detail.items.map((item, index) => {
                  const view = describeItem(item);
                  return (
                    <li key={item.item_id} className={styles.item}>
                      <div className={styles.itemHead}>
                        <span className={`tag ${view.tag}`}>{view.label}</span>
                        {view.who ? <span className={styles.itemName}>{view.who}</span> : null}
                        <span className={styles.itemIndex}>#{index + 1}</span>
                      </div>
                      {view.mono ? (
                        <pre className={styles.itemCode}>{view.text || '(empty)'}</pre>
                      ) : (
                        <p className={styles.itemText}>{view.text || '(empty)'}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
