import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { api, errorMessage, streamChat } from '../api';
import { useApp } from '../app/AppContext';
import type { DreamStatus } from '../types';
import {
  chatReducer,
  conversations,
  INITIAL_CHAT_STATE,
  newTurn,
  type ChatState,
  type Exchange,
} from './chatState';

const MEMORY_KEY = 'insurance-demo.memory';

/** The same reason the rail gives when the pipeline belongs to the deployed app. */
const NOT_AVAILABLE_HERE =
  "Runs start from the deployed app. The pipeline belongs to the app's identity, so this view cannot start one.";

export interface SendOptions {
  /** Overrides the Memory switch for this message (the guide sets it per step). */
  memory?: boolean;
  /** Overrides the model picker for this message. */
  model?: string;
  /** The guide's "What to point at" note for this turn. */
  watch?: string | null;
  /** Start a new conversation before this message. Used by the guide, which can change the Memory switch in the same step. */
  newConversation?: boolean;
  conversationLabel?: string;
  conversationContext?: string;
  guideStepId?: string;
}

export interface ChatContextValue extends ChatState {
  memory: boolean;
  setMemory: (value: boolean, persona: string) => void;
  model: string;
  setModel: (id: string) => void;
  send: (persona: string, text: string, options?: SendOptions) => Promise<void>;
  retry: (persona: string, exchange: Exchange) => void;
  newConversation: (persona: string, scene?: { title: string; body: string }) => void;
  startPipeline: (persona: string) => Promise<void>;
  /** Stops any stream for the shopper and clears the transcript. Called after a reset. */
  clearPersona: (persona: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

let idCounter = 0;
function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function readMemory(): boolean {
  try {
    return window.localStorage.getItem(MEMORY_KEY) !== 'off';
  } catch {
    return true;
  }
}

export interface ChatProviderProps {
  defaultModel: string;
  children: ReactNode;
}

/** Conversations for every shopper, the Memory switch, the model choice, and the streams behind them. */
export function ChatProvider({ defaultModel, children }: ChatProviderProps) {
  const { dream, refreshDream, guide, setGuideIndex, setPendingGuideStep } = useApp();
  const [state, dispatch] = useReducer(chatReducer, INITIAL_CHAT_STATE);
  const [memory, setMemoryState] = useState<boolean>(readMemory);
  const [model, setModelState] = useState<string>(defaultModel);

  // Refs hold the latest values for the callbacks below. Each callback is stable, so the context value only
  // changes when the state does.
  const stateRef = useRef(state);
  const memoryRef = useRef(memory);
  const modelRef = useRef(model);
  const dreamRef = useRef<DreamStatus | null>(dream);
  const streams = useRef(new Map<string, { persona: string; controller: AbortController }>());

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    dreamRef.current = dream;
    dispatch({ type: 'pipelineSync', dream });
  }, [dream]);

  const send = useCallback(async (persona: string, rawText: string, options: SendOptions = {}) => {
    const text = rawText.trim();
    if (!text) return;
    const chat = stateRef.current.chats[persona];
    if (chat?.busy) return;

    const useMemory = options.memory ?? memoryRef.current;
    const useModel = options.model ?? modelRef.current;
    const startNew = options.newConversation === true || chat?.pendingNew === true;
    const sessionId = startNew ? undefined : (chat?.sessionId ?? undefined);
    if (options.newConversation && (!chat?.pendingNew || options.conversationLabel)) {
      dispatch({ type: 'divider', persona, id: newId('divider'), label: options.conversationLabel ?? 'New conversation', context: options.conversationContext, at: Date.now() });
    }
    const localId = newId('turn');
    const exchangeId = newId('exchange');
    const controller = new AbortController();
    streams.current.set(localId, { persona, controller });

    dispatch({
      type: 'send',
      persona,
      exchangeId,
      text,
      guideStepId: options.guideStepId,
      turn: newTurn(localId, useMemory, useModel, options.watch ?? null, Date.now()),
    });

    try {
      await streamChat(
        { persona, message: text, session_id: sessionId, memory: useMemory, model: useModel, evaluate: true },
        (event) => dispatch({ type: 'event', persona, localId, event, at: Date.now() }),
        controller.signal,
      );
      dispatch({ type: 'streamClosed', persona, localId, message: null, at: Date.now() });
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        dispatch({ type: 'streamClosed', persona, localId, message: errorMessage(err), at: Date.now() });
      }
    } finally {
      streams.current.delete(localId);
    }
  }, []);

  const retry = useCallback(
    (persona: string, exchange: Exchange) => {
      const current = conversations(stateRef.current.chats[persona]?.items ?? []).at(-1);
      if (!current?.items.some(item => item.id === exchange.id)) return;
      const position = guide.findIndex(step => step.id === exchange.guideStepId);
      if (position >= 0) {
        setGuideIndex(position);
        setPendingGuideStep({ position, previousAttempt: exchange.id });
      }
      void send(persona, exchange.text, { memory: exchange.turn.memory, model: exchange.turn.model, guideStepId: exchange.guideStepId });
    },
    [send, guide, setGuideIndex, setPendingGuideStep],
  );

  const newConversation = useCallback((persona: string, scene?: { title: string; body: string }) => {
    if (stateRef.current.chats[persona]?.busy) return;
    if (scene) {
      dispatch({ type: 'scene', persona, id: newId('scene'), title: scene.title, body: scene.body, at: Date.now() });
    } else {
      dispatch({ type: 'divider', persona, id: newId('divider'), label: 'New conversation', at: Date.now() });
    }
  }, []);

  const setMemory = useCallback((value: boolean, persona: string) => {
    if (value === memoryRef.current) return;
    memoryRef.current = value;
    setMemoryState(value);
    try {
      window.localStorage.setItem(MEMORY_KEY, value ? 'on' : 'off');
    } catch {
      // Storage can be unavailable. The switch still works for this page.
    }
    dispatch({
      type: 'note',
      persona,
      id: newId('note'),
      text: value
        ? 'Memory switched on. The assistant can recall what it has saved about this shopper.'
        : 'Memory switched off. The assistant now only knows what is said in this conversation.',
      at: Date.now(),
    });
    dispatch({ type: 'pendingNew', persona });
  }, []);

  const setModel = useCallback((id: string) => {
    modelRef.current = id;
    setModelState(id);
  }, []);

  const startPipeline = useCallback(
    async (persona: string) => {
      const id = newId('pipeline');
      const current = dreamRef.current;
      const previousRuns = (current?.runs ?? []).map((run) => run.name);
      dispatch({ type: 'pipelineStart', persona, id, at: Date.now(), previousRuns });
      // The backend reports when a run cannot start here. Skip the request in that case: the browser logs every
      // refused request as a console error, and the reason is already known.
      if (current === null) {
        dispatch({ type: 'pipelineFailed', persona, id, message: 'The pipeline status has not loaded yet. Wait a few seconds, then choose this step again from All steps.' });
        return;
      }
      if (current.available === false) {
        dispatch({ type: 'pipelineFailed', persona, id, message: NOT_AVAILABLE_HERE });
        return;
      }
      try {
        await api.startDreamRun();
        await refreshDream();
      } catch (err: unknown) {
        dispatch({ type: 'pipelineFailed', persona, id, message: errorMessage(err) });
      }
    },
    [refreshDream],
  );

  const clearPersona = useCallback((persona: string) => {
    for (const [localId, stream] of streams.current) {
      if (stream.persona === persona) {
        stream.controller.abort();
        streams.current.delete(localId);
      }
    }
    dispatch({ type: 'reset', persona });
  }, []);

  const value = useMemo<ChatContextValue>(
    () => ({
      ...state,
      memory,
      setMemory,
      model,
      setModel,
      send,
      retry,
      newConversation,
      startPipeline,
      clearPersona,
    }),
    [state, memory, setMemory, model, setModel, send, retry, newConversation, startPipeline, clearPersona],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
