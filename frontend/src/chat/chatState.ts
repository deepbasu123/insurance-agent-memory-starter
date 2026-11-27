import { IN_FLIGHT } from '../app/AppContext';
import type { DreamStatus, ProductsEvent, TurnMetrics, TurnStreamEvent } from '../types';

/*
 * The conversation store. One transcript per shopper, kept in memory for the page session.
 * It is never reloaded from the server, so a page reload starts each shopper with an empty chat.
 */

export type TurnStatus = 'running' | 'done' | 'error';

export interface TurnState {
  localId: string;
  status: TurnStatus;
  memory: boolean;
  model: string;
  startedAt: number;
  finishedAt: number | null;
  /** Every event the stream sent for this turn, in arrival order. Activity rows are built from these. */
  events: TurnStreamEvent[];
  answer: string | null;
  products: ProductsEvent[];
  metrics: TurnMetrics | null;
  error: string | null;
  /** The stream closed while quality checks were still open. */
  streamEnded: boolean;
  /** The presenter's "What to point at" note, from the guide step that sent this turn. */
  watch: string | null;
}

export interface Exchange {
  kind: 'exchange';
  id: string;
  text: string;
  turn: TurnState;
  guideStepId?: string;
}

export interface Divider {
  kind: 'divider';
  id: string;
  label: string;
  context?: string;
  at: number;
}

export interface Note {
  kind: 'note';
  id: string;
  text: string;
  at: number;
}

/** A narrated break between sessions, distinct from shopper and assistant messages. */
export interface StoryScene {
  kind: 'scene';
  id: string;
  title: string;
  body: string;
  at: number;
}

/** One background pipeline run started from this chat. */
export interface PipelineItem {
  kind: 'pipeline';
  id: string;
  startedAt: number;
  /** The server refused or failed to start the run. The message is the server's own text. */
  error: string | null;
  /** Run names that existed before the click, so the new run can be told apart from older ones. */
  previousRuns: string[];
  /** The run this block follows, once the server has reported it. */
  runName: string | null;
  /** The terminal state of that run, once it has ended. */
  result: string | null;
}

export type TranscriptItem = Exchange | Divider | Note | PipelineItem | StoryScene;

export interface Conversation {
  id: string;
  label: string;
  context?: string;
  items: Exclude<TranscriptItem, Divider>[];
}

/** A boundary starts a separate visible chat; prior messages stay in the history drawer. */
export function conversations(items: TranscriptItem[]): Conversation[] {
  const groups: Conversation[] = [];
  let current: Conversation = { id: 'initial', label: 'Conversation', items: [] };
  for (const item of items) {
    if (item.kind === 'divider') {
      if (current.items.some(entry => entry.kind === 'exchange' || entry.kind === 'pipeline')) {
        groups.push(current);
        current = { id: item.id, label: item.label, context: item.context, items: [] };
      } else {
        current = { ...current, id: item.id, label: item.label, context: item.context };
      }
    } else {
      current.items.push(item);
    }
  }
  if (items.length) groups.push(current);
  return groups;
}

export interface ShopperChat {
  items: TranscriptItem[];
  /** The conversation to continue. Null before the first message and after a new conversation. */
  sessionId: string | null;
  /** The next message starts a new conversation (after a new conversation or a Memory switch). */
  pendingNew: boolean;
  /** A turn is streaming up to its done event. The composer is disabled meanwhile. */
  busy: boolean;
  /** Bumps when memory may have changed, so the rail reloads. */
  version: number;
}

export interface MemoryMark {
  op: 'created' | 'updated' | 'deleted';
  at: number;
}

export interface ChatState {
  chats: Record<string, ShopperChat>;
  /** The latest memory change per path, per shopper. The rail flashes entries that changed. */
  marks: Record<string, Record<string, MemoryMark>>;
}

export const EMPTY_CHAT: ShopperChat = { items: [], sessionId: null, pendingNew: false, busy: false, version: 0 };

export function newTurn(localId: string, memory: boolean, model: string, watch: string | null, now: number): TurnState {
  return {
    localId,
    status: 'running',
    memory,
    model,
    startedAt: now,
    finishedAt: null,
    events: [],
    answer: null,
    products: [],
    metrics: null,
    error: null,
    streamEnded: false,
    watch,
  };
}

export type ChatAction =
  | { type: 'send'; persona: string; exchangeId: string; text: string; turn: TurnState; guideStepId?: string }
  | { type: 'event'; persona: string; localId: string; event: TurnStreamEvent; at: number }
  | { type: 'streamClosed'; persona: string; localId: string; message: string | null; at: number }
  | { type: 'divider'; persona: string; id: string; label: string; context?: string; at: number }
  | { type: 'scene'; persona: string; id: string; title: string; body: string; at: number }
  | { type: 'note'; persona: string; id: string; text: string; at: number }
  | { type: 'pendingNew'; persona: string }
  | { type: 'pipelineStart'; persona: string; id: string; at: number; previousRuns: string[] }
  | { type: 'pipelineFailed'; persona: string; id: string; message: string }
  | { type: 'pipelineSync'; dream: DreamStatus | null }
  | { type: 'reset'; persona: string };

function updateChat(state: ChatState, persona: string, change: (chat: ShopperChat) => ShopperChat): ChatState {
  const current = state.chats[persona] ?? EMPTY_CHAT;
  return { ...state, chats: { ...state.chats, [persona]: change(current) } };
}

function updateTurn(items: TranscriptItem[], localId: string, change: (turn: TurnState) => TurnState): TranscriptItem[] {
  return items.map((item) =>
    item.kind === 'exchange' && item.turn.localId === localId ? { ...item, turn: change(item.turn) } : item,
  );
}

function applyTurnEvent(turn: TurnState, event: TurnStreamEvent, at: number): TurnState {
  const withEvent: TurnState = { ...turn, events: [...turn.events, event] };
  switch (event.type) {
    case 'products':
      return { ...withEvent, products: [...turn.products, event] };
    case 'answer':
      return { ...withEvent, answer: event.text };
    case 'done':
      return { ...withEvent, status: 'done', finishedAt: at, metrics: event.metrics };
    case 'error':
      return { ...withEvent, status: 'error', finishedAt: at, error: event.message };
    default:
      return withEvent;
  }
}

/** Checks whether a quality check has a verdict or a rationale yet. */
export function checkFinished(check: { passed?: boolean | null; rationale?: string | null; ms?: number | null }): boolean {
  return check.passed != null || (check.rationale ?? '') !== '' || check.ms != null;
}

/** Brings each pipeline block in line with the latest pipeline status. */
function syncPipelines(chats: Record<string, ShopperChat>, dream: DreamStatus | null): Record<string, ShopperChat> {
  if (!dream) return chats;
  const current = dream.current;
  const runs = dream.runs ?? [];
  const next: Record<string, ShopperChat> = {};
  for (const [persona, chat] of Object.entries(chats)) {
    let changed = false;
    const items = chat.items.map((item): TranscriptItem => {
      if (item.kind !== 'pipeline' || item.error !== null) return item;
      let runName = item.runName;
      if (runName === null && current && !item.previousRuns.includes(current.name)) {
        runName = current.name;
      }
      if (runName === null) return item;
      const run = current && current.name === runName ? current : runs.find((candidate) => candidate.name === runName);
      const result = run && !IN_FLIGHT.has(run.state) ? run.state : null;
      if (runName === item.runName && result === item.result) return item;
      changed = true;
      return { ...item, runName, result };
    });
    next[persona] = changed ? { ...chat, items } : chat;
  }
  return next;
}

/** True when the turn whose stream just closed had not reached its done event. */
function streamingTurnEnded(chat: ShopperChat, localId: string): boolean {
  return chat.items.some((item) => item.kind === 'exchange' && item.turn.localId === localId && item.turn.status === 'running');
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'send':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: [...chat.items, { kind: 'exchange', id: action.exchangeId, text: action.text, turn: action.turn, guideStepId: action.guideStepId }],
        busy: true,
        pendingNew: false,
      }));

    case 'event': {
      const { event } = action;
      const next = updateChat(state, action.persona, (chat) => {
        const items = updateTurn(chat.items, action.localId, (turn) => applyTurnEvent(turn, event, action.at));
        switch (event.type) {
          case 'start':
            return { ...chat, items, sessionId: event.session_id };
          case 'done':
            return { ...chat, items, sessionId: event.session_id || chat.sessionId, busy: false, version: chat.version + 1 };
          case 'error':
            return { ...chat, items, busy: false, version: chat.version + 1 };
          case 'memory':
            return { ...chat, items, version: chat.version + 1 };
          default:
            return { ...chat, items };
        }
      });
      if (event.type !== 'memory') return next;
      return {
        ...next,
        marks: {
          ...state.marks,
          [action.persona]: { ...(state.marks[action.persona] ?? {}), [event.path]: { op: event.op, at: action.at } },
        },
      };
    }

    case 'streamClosed':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        // Only a turn that was still streaming frees the composer. A stream that ends after its done event (the
        // quality checks) must not re-enable the composer while a newer turn is streaming.
        busy: streamingTurnEnded(chat, action.localId) ? false : chat.busy,
        items: updateTurn(chat.items, action.localId, (turn) => {
          if (turn.status === 'running') {
            return {
              ...turn,
              status: 'error',
              finishedAt: action.at,
              error: action.message ?? 'The connection closed before the answer finished.',
            };
          }
          return { ...turn, streamEnded: true };
        }),
        version: chat.version + 1,
      }));

    case 'divider':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: [...chat.items, { kind: 'divider', id: action.id, label: action.label, context: action.context, at: action.at }],
        sessionId: null,
        pendingNew: true,
      }));

    case 'scene':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: [...chat.items, { kind: 'scene', id: action.id, title: action.title, body: action.body, at: action.at }],
        sessionId: null,
        pendingNew: true,
      }));

    case 'note':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: [...chat.items, { kind: 'note', id: action.id, text: action.text, at: action.at }],
      }));

    case 'pendingNew':
      return updateChat(state, action.persona, (chat) => ({ ...chat, sessionId: null, pendingNew: true }));

    case 'pipelineStart':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: [
          ...chat.items,
          {
            kind: 'pipeline',
            id: action.id,
            startedAt: action.at,
            error: null,
            previousRuns: action.previousRuns,
            runName: null,
            result: null,
          },
        ],
        version: chat.version + 1,
      }));

    case 'pipelineFailed':
      return updateChat(state, action.persona, (chat) => ({
        ...chat,
        items: chat.items.map((item) =>
          item.kind === 'pipeline' && item.id === action.id ? { ...item, error: action.message } : item,
        ),
      }));

    case 'pipelineSync': {
      const chats = syncPipelines(state.chats, action.dream);
      return chats === state.chats ? state : { ...state, chats };
    }

    case 'reset':
      return {
        chats: { ...state.chats, [action.persona]: { ...EMPTY_CHAT, version: (state.chats[action.persona]?.version ?? 0) + 1 } },
        marks: { ...state.marks, [action.persona]: {} },
      };
  }
}

export const INITIAL_CHAT_STATE: ChatState = { chats: {}, marks: {} };
