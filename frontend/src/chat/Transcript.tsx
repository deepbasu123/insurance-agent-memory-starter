import type { RefObject } from 'react';
import { Car, Coffee, House, Layers, MessagesSquare, Sparkles } from 'lucide-react';
import type { GuideStep } from '../types';
import { MESSAGE_ID } from './Composer';
import { Exchange } from './Exchange';
import { PipelineBlock } from './PipelineBlock';
import { StoryIntro } from './StoryIntro';
import { conversations, type TranscriptItem, type Divider } from './chatState';
import styles from './assistant.module.css';

export interface TranscriptProps {
  items: TranscriptItem[];
  persona: string;
  bts: boolean;
  opener: string;
  /** Marks the end of the conversation. The chat scrolls to it while a turn streams. */
  endRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  onStarter: (text: string) => void;
  storySteps: GuideStep[];
  storyName: string;
  onStartStory: () => void;
}

/** The conversation for one shopper, in order. Its independent scroller keeps the composer in reach. */
export function Transcript({ items, persona, bts, opener, endRef, scrollRef, onStarter, storySteps, storyName, onStartStory }: TranscriptProps) {
  const latestExchange = [...items].reverse().find((item) => item.kind === 'exchange');
  const groups = conversations(items);
  const current = groups.at(-1);
  const previous = groups.slice(0, -1);

  const renderItem = (item: Exclude<TranscriptItem, Divider>) => {
    switch (item.kind) {
      case 'exchange':
        return <Exchange key={item.id} item={item} persona={persona} bts={bts}
          isLatest={latestExchange?.kind === 'exchange' && latestExchange.id === item.id && current?.items.some(entry => entry.id === item.id) === true} />;
      case 'note':
        return <p key={item.id} className={styles.note}>{item.text}</p>;
      case 'scene':
        return <article key={item.id} className={styles.coffeeScene} aria-label="Coffee break between conversations">
          <span className={styles.sceneIcon} aria-hidden="true"><Coffee size={24}/></span>
          <div><p className={styles.sceneEyebrow}>A moment in {storyName}’s story</p><h3>{item.title}</h3><p>{item.body}</p>
            <span className={styles.sceneMemory}><Layers size={13} aria-hidden="true"/>Same shopper · new conversation next</span>
          </div>
        </article>;
      case 'pipeline':
        if (bts) return <PipelineBlock key={item.id} item={item} persona={persona} />;
        if (item.error !== null) return <p key={item.id} className={styles.note}>The background memory run did not start here.</p>;
        if (item.result === 'SUCCEEDED') return <p key={item.id} className={styles.note}>The background run updated memory.</p>;
        if (item.result !== null) return <p key={item.id} className={styles.note}>The background memory run ended as {item.result.toLowerCase()}.</p>;
        return null;
    }
  };

  return (
    <div ref={scrollRef} className={styles.transcript} role="log" aria-live="off" aria-label="Conversation" tabIndex={0}>
      {items.length === 0 && storySteps.length > 0 ? <StoryIntro name={storyName} steps={storySteps} onStart={onStartStory}/> : items.length === 0 ? (
        <div className={styles.empty}>
          <span className={`studio-orb ${styles.emptyOrb}`} aria-hidden="true"><Sparkles /></span>
          <p className={styles.emptyEyebrow}>Your next comparison starts here</p>
          <p className={styles.opener}>{opener}</p>
          <p className={styles.emptyHint}>Compare cover, pick up a previous conversation, or follow the guided demo. Tool calls and memory updates appear here as they happen.</p>
          <div className={styles.starters}>
            {[{ label: 'Car insurance', icon: Car, prompt: 'Help me compare car insurance.' }, { label: 'Home insurance', icon: House, prompt: 'Help me compare home and contents insurance.' }].map(({ label, icon: Icon, prompt }) => <button key={label} type="button" onClick={() => { onStarter(prompt); document.getElementById(MESSAGE_ID)?.focus(); }}><Icon size={18} aria-hidden="true" />{label}</button>)}
          </div>
        </div>
      ) : null}
      {previous.length ? <details key={`history-${current?.id}`} className={styles.previousChats}>
        <summary><MessagesSquare size={15} aria-hidden="true"/>Earlier chats <span>{previous.length}</span></summary>
        <div className={styles.historyContent}>{previous.map((group, i) => <section key={group.id} className={styles.archivedChat} aria-label={`Earlier chat ${i + 1}`}>
          <h3>Chat {i + 1} · {group.label}</h3>{group.items.map(renderItem)}
        </section>)}</div>
      </details> : null}
      {current ? <div key={`chat-${current.id}`} className={styles.currentChat} aria-label="Current chat messages">{current.items.map(renderItem)}</div> : null}
      <div ref={endRef} className={styles.end} aria-hidden="true" />
    </div>
  );
}
