import { InlineError } from '../components/ui/InlineError';
import { Sparkles } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Markdown } from '../lib/Markdown';
import { ActivityBlock } from './ActivityBlock';
import { useChat } from './ChatContext';
import type { Exchange as ExchangeItem } from './chatState';
import { Products } from './Products';
import styles from './assistant.module.css';

export interface ExchangeProps {
  item: ExchangeItem;
  persona: string;
  /** Behind the scenes on: the activity block is shown. Off: the events are still kept, just not drawn. */
  bts: boolean;
  isLatest: boolean;
}

/** One shopper message and the assistant's turn: activity, reply, result cards, the guide's note, and any error. */
export function Exchange({ item, persona, bts, isLatest }: ExchangeProps) {
  const { retry } = useChat();
  const { personaInfo } = useApp();
  const shopper = personaInfo(persona);
  const turn = item.turn;
  const running = turn.status === 'running';

  return (
    <div className={styles.exchange} data-exchange={item.id} data-turn-top>
      <div className={styles.shopperRow}>
        <p className={styles.shopperBubble}>{item.text}</p>
        <span className={styles.shopperAvatar} aria-label={shopper?.name ?? persona}>{shopper?.initials ?? persona.slice(0, 2).toUpperCase()}</span>
      </div>

      <div className={styles.agentIdentity}><span className="studio-orb" aria-hidden="true"><Sparkles /></span><strong>Comparison assistant</strong></div>

      {bts ? <ActivityBlock turn={turn} isLatest={isLatest} /> : null}

      {!bts && running && turn.answer === null ? (
        <div className={styles.typing} role="status" aria-label="The assistant is replying">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      ) : null}

      {turn.answer !== null ? (
        <div className={styles.assistantRow}>
          <div className={styles.answerBubble}>
            <Markdown text={turn.answer} />
          </div>
        </div>
      ) : null}

      {turn.products.map((data, index) => (
        <Products key={index} data={data} />
      ))}

      {turn.watch ? (
        <p className={styles.watch}>
          <strong>What to point at:</strong> {turn.watch}
        </p>
      ) : null}

      {turn.status === 'error' ? (
        <div className={styles.errorBox}>
          <InlineError
            title="The reply did not finish"
            message={turn.error ?? 'The assistant stopped before it replied.'}
            onRetry={isLatest ? () => retry(persona, item) : undefined}
            retryLabel="Try again"
          />
        </div>
      ) : null}
    </div>
  );
}
