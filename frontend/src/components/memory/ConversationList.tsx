import { formatDate, relativeTime } from '../../lib/format';
import type { SessionSummary } from '../../types';
import { EmptyState } from '../ui/EmptyState';
import styles from './memory.module.css';

export interface ConversationListProps {
  sessions: SessionSummary[];
  onOpen: (session: SessionSummary) => void;
  activeId?: string | null;
  emptyTitle?: string;
  emptyBody?: string;
}

function seededDate(value: string): string {
  return Number.isNaN(Date.parse(value)) ? value : formatDate(value);
}

/**
 * Conversations for one shopper. Seeded history shows its simulated date. Live chats show
 * how long ago they were last active. What-if lanes from the compare step are hidden.
 */
export function ConversationList({ sessions, onOpen, activeId = null, emptyTitle, emptyBody }: ConversationListProps) {
  const visible = sessions.filter((session) => session.kind !== 'comparison');
  if (visible.length === 0) {
    return <EmptyState title={emptyTitle ?? 'No conversations yet'} body={emptyBody} />;
  }
  return (
    <ul className={styles.conversations} aria-label="Conversations">
      {visible.map((session) => {
        const seeded = session.kind === 'seeded';
        return (
          <li key={session.session_id}>
            <button
              type="button"
              className={styles.conversation}
              aria-current={activeId === session.session_id ? 'true' : undefined}
              onClick={() => onOpen(session)}
            >
              <span className={styles.convTitle}>{session.title}</span>
              <span className={styles.convMeta}>
                {seeded ? (
                  <>
                    <span className="tag tag-muted">Seeded history</span>
                    <span>
                      {session.simulated_date
                        ? seededDate(session.simulated_date)
                        : relativeTime(session.create_time)}
                    </span>
                  </>
                ) : (
                  <span>{relativeTime(session.last_activity_time ?? session.create_time)}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
