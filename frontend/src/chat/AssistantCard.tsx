import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Layers, MessageSquarePlus, Sparkles } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useChat } from './ChatContext';
import { conversations, EMPTY_CHAT } from './chatState';
import { Composer } from './Composer';
import { GuideStrip } from './GuideStrip';
import { Transcript } from './Transcript';
import { useFollow } from './useFollow';
import type { SiteSkin } from '../types';
import styles from './assistant.module.css';

const OPENER: Record<SiteSkin, (first: string) => string> = {
  uk: (first) => `Hello ${first}. What would you like to compare today?`,
  au: (first) => `Hi ${first}, what would you like to compare today?`,
};

export interface AssistantCardProps {
  draft: string;
  onDraftChange: (value: string) => void;
}

/**
 * The assistant: header, transcript, and the dock (guide strip and composer). The transcript scrolls inside the card;
 * the dock reserves space for the message box and guide.
 */
export function AssistantCard({ draft, onDraftChange }: AssistantCardProps) {
  const { site, persona, personaInfo, models, guide, guideIndex, setGuideIndex, guideRunStart, setGuideRunStart, pendingGuideStep: pendingStep, setPendingGuideStep: setPendingStep, guideCollapsed, setGuideCollapsed, bts, setBts, setPersona, requestReset } =
    useApp();
  const { chats, memory, setMemory, model, setModel, send, newConversation, startPipeline } = useChat();
  const info = personaInfo(persona);
  const chat = chats[persona] ?? EMPTY_CHAT;
  const first = info?.name.split(' ')[0] ?? persona;
  const suburb = info?.location.split(',')[0] ?? '';
  const nextStep = guide[guideIndex];
  const stepBusy = nextStep ? (chats[nextStep.persona]?.busy ?? false) : false;
  const completedStep = (target: string, id: string) => {
    const attempts = chats[target]?.items.filter(item => item.kind === 'exchange') ?? [];
    const latestFirst = attempts.findLastIndex(item => item.guideStepId === guide[0]?.id);
    const attempt = attempts.slice(Math.max(0, latestFirst)).findLast(item => item.guideStepId === id);
    return attempt?.turn.status === 'done' && attempt.turn.startedAt >= guideRunStart;
  };
  const missingPrevious = nextStep?.requires && !completedStep(nextStep.persona, nextStep.requires);
  const canRun = nextStep !== undefined && !stepBusy && !missingPrevious && (nextStep.action !== 'chat' || (nextStep.prompt ?? '') !== '');
  const groups = conversations(chat.items);
  const current = groups.at(-1);
  const [lastWatch, setLastWatch] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const newestExchange = [...chat.items].reverse().find((item) => item.kind === 'exchange' || item.kind === 'scene' || item.kind === 'divider')?.id ?? null;
  const { endHidden, jump } = useFollow(chat.items, newestExchange, scrollRef, chat.items.length === 0);

  // The dock's height is published as --dock-h, so scroll targets clear it.
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return undefined;
    const apply = () => document.documentElement.style.setProperty('--dock-h', `${dock.offsetHeight}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(dock);
    return () => observer.disconnect();
  }, []);

  // Advance only after a real reply finishes. A failed step stays available for retry.
  useEffect(() => {
    if (!pendingStep) return;
    const step = guide[pendingStep.position];
    if (!step) return;
    const attempt = chats[step.persona]?.items.findLast(item => item.kind === 'exchange' && item.guideStepId === step.id);
    if (attempt?.kind === 'exchange' && attempt.id !== pendingStep.previousAttempt && attempt.turn.status === 'done') {
      setGuideIndex(pendingStep.position + 1);
      setPendingStep(null);
    }
  }, [chats, guide, pendingStep, setGuideIndex]);

  /** Runs the next guide step: switches shopper and Memory if the step asks, then sends, runs or resets. */
  const runStep = (position = guideIndex) => {
    const step = guide[position];
    if (!step || chats[step.persona]?.busy) return;
    if (step.requires && !completedStep(step.persona, step.requires)) return;
    const target = step.persona;
    const memoryChanged = step.memory !== null && step.memory !== memory;
    const useMemory = step.memory ?? memory;
    if (target !== persona) setPersona(target);
    if (step.memory !== null && memoryChanged) setMemory(step.memory, target);

    if (step.action === 'scene') {
      setGuideIndex(position + 1);
      setLastWatch(null);
      newConversation(target, { title: step.title, body: 'Her next message starts a fresh conversation. Any memory saved earlier stays with her shopper profile.' });
      return;
    }
    if (step.action === 'chat' && step.prompt) {
      setLastWatch(null);
      const previousAttempt = chats[target]?.items.findLast(item => item.kind === 'exchange' && item.guideStepId === step.id)?.id;
      setPendingStep({ position, previousAttempt });
      void send(target, step.prompt, {
        memory: useMemory,
        watch: step.watch || null,
        newConversation: step.new_conversation || memoryChanged,
        conversationLabel: step.conversation_label,
        conversationContext: step.conversation_context,
        guideStepId: step.id,
      });
      return;
    }
    setLastWatch(step.watch || null);
    setGuideIndex(position + 1);
    if (step.action === 'dream') {
      if (!bts) setBts(true);
      void startPipeline(target);
      return;
    }
    if (step.action === 'forget') requestReset(target);
  };

  return (
    <section className={styles.card} aria-labelledby="assistant-title">
      <header className={styles.header}>
        <span className="studio-orb" aria-hidden="true"><Sparkles /></span>
        <div className={styles.headerText}>
          <h2 id="assistant-title" className={styles.assistantName}>
            Comparison assistant
          </h2>
          <p className={styles.who}>
            {info?.name ?? persona}
            {suburb ? `, ${suburb}` : ''}
          </p>
        </div>
        <label className={styles.headerModel}>
          <span>Model</span>
          <span className={styles.modelControl}>
            <select name="model" value={model} onChange={(event) => setModel(event.target.value)} disabled={chat.busy}>
              {models.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </span>
        </label>
        <span className={`studio-status ${styles.memoryStatus}`} data-on={memory}><Layers size={12} aria-hidden="true" />Memory {memory ? 'on' : 'off'}</span>
        <button
          type="button"
          className={`btn btn-secondary btn-sm ${styles.newButton}`}
          disabled={chat.items.length === 0 || chat.busy}
          onClick={() => newConversation(persona)}
          aria-label="New conversation"
          title="New conversation"
        >
          <MessageSquarePlus size={17} aria-hidden="true" />
        </button>
      </header>

      {current ? <div className={styles.chatBand} role="status" aria-live="polite" aria-label="Current conversation">
        <span className={styles.chatNumber}>Chat {groups.length}</span>
        <div><h3>{current.label}</h3>{current.context ? <p>{current.context}</p> : null}</div>
        <span className={styles.newChatBadge}><MessageSquarePlus size={13} aria-hidden="true"/>New conversation</span>
      </div> : null}

      <Transcript items={chat.items} persona={persona} bts={bts} opener={OPENER[site](first)} endRef={endRef} scrollRef={scrollRef} onStarter={onDraftChange}
        storySteps={guide.filter(step => step.persona === persona && step.chapter)} storyName={first} onStartStory={() => runStep(0)} />

      <div ref={dockRef} className={styles.dock} data-dock>
        {endHidden && chat.items.length > 0 ? (
          <button type="button" className={styles.jump} onClick={jump}>
            Jump to latest
          </button>
        ) : null}
        <GuideStrip
          steps={guide}
          index={guideIndex}
          collapsed={guideCollapsed}
          bts={bts}
          canRun={canRun}
          runHint={stepBusy ? 'Wait for the reply to finish, then run this step.' : missingPrevious ? 'Complete the previous story chat first.' : null}
          personaName={(id) => personaInfo(id)?.name ?? id}
          lastWatch={lastWatch}
          onRun={() => runStep()}
          onJump={(position) => {
            setPendingStep(null);
            setGuideIndex(position);
            setLastWatch(null);
          }}
          onCollapse={setGuideCollapsed}
          onRestart={() => { setPendingStep(null); setGuideRunStart(Date.now()); setGuideIndex(0); }}
        />
        <Composer
          value={draft}
          onChange={onDraftChange}
          disabled={chat.busy}
          onSend={(text) => {
            onDraftChange('');
            void send(persona, text, { memory, model });
          }}
        />
      </div>
    </section>
  );
}
