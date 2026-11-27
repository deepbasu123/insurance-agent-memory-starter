import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import { useChat } from '../chat/ChatContext';
import { ConversationList } from '../components/memory/ConversationList';
import { SessionSheet } from '../components/memory/SessionSheet';
import { Sheet } from '../components/ui/Sheet';
import { useShopperState } from '../state/useShopperState';
import type { SessionSummary } from '../types';
import { MemorySection } from './MemorySection';
import { OpenSection } from './OpenSection';
import styles from './rail.module.css';

/** The Behind the scenes rail: saved memory and the links into Databricks. */
export function Rail() {
  const { persona, personaInfo, dreamFinishCount } = useApp();
  const { chats, memory } = useChat();
  const info = personaInfo(persona);
  const firstName = info?.name.split(' ')[0] ?? persona;
  const shopper = useShopperState(persona);
  const version = chats[persona]?.version ?? 0;
  const { refresh } = shopper;
  const [rawOpen, setRawOpen] = useState(false);
  const [session, setSession] = useState<SessionSummary | null>(null);

  // Memory can change after a turn, a reset or a pipeline run. Reload the shopper's entries when it does.
  useEffect(() => {
    if (version > 0) void refresh();
  }, [version, refresh]);
  useEffect(() => {
    if (dreamFinishCount > 0) void refresh();
  }, [dreamFinishCount, refresh]);

  const conversations = (shopper.data?.sessions ?? []).filter((item) => item.kind !== 'comparison');

  return (
    <aside className={`dbx-light ${styles.rail}`} aria-label="Behind the scenes">
      <MemorySection
        persona={persona}
        firstName={firstName}
        state={shopper.data}
        loading={shopper.loading}
        error={shopper.error}
        refresh={refresh}
        memoryOn={memory}
      />
      <OpenSection sessionCount={conversations.length} onRaw={() => setRawOpen(true)} />

      <Sheet
        open={rawOpen}
        onClose={() => setRawOpen(false)}
        title="Raw conversations"
        subtitle="Stored turns for this shopper. Read only."
        side="right"
        theme="dbx-light"
      >
        <ConversationList
          sessions={conversations}
          onOpen={(item) => {
            setRawOpen(false);
            setSession(item);
          }}
          emptyTitle="No conversations yet"
          emptyBody="Conversations appear here as the shopper uses the assistant."
        />
      </Sheet>
      <SessionSheet persona={persona} session={session} onClose={() => setSession(null)} />
    </aside>
  );
}
