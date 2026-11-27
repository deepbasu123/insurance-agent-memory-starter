import type {
  Architecture,
  Bootstrap,
  DreamStatus,
  EvaluationSummary,
  Health,
  MemoryEntry,
  SessionDetail,
  ShopperState,
  SqlResult,
  TurnStreamEvent,
} from './types';

/** An error the server reported (its `detail` text) or a transport failure. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.name === 'AbortError') return 'The request was cancelled.';
  if (error instanceof TypeError) return 'The app could not reach the server. Check the connection and try again.';
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

async function errorFrom(res: Response): Promise<ApiError> {
  let message = res.statusText ? `${res.status} ${res.statusText}` : `Request failed with status ${res.status}`;
  try {
    const text = await res.text();
    if (text) {
      try {
        const body = JSON.parse(text) as { detail?: unknown };
        if (typeof body.detail === 'string') {
          message = body.detail;
        } else if (Array.isArray(body.detail)) {
          message = body.detail
            .map((item: { msg?: unknown }) => (typeof item.msg === 'string' ? item.msg : JSON.stringify(item)))
            .join('; ');
        }
      } catch {
        message = text.slice(0, 300);
      }
    }
  } catch {
    // Keep the status-based message.
  }
  return new ApiError(message, res.status);
}

type QueryValue = string | number | boolean | null | undefined;

export function query(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' }, signal });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

async function sendJson<T>(method: 'POST' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

export const api = {
  health: (signal?: AbortSignal) => getJson<Health>('/api/health', signal),
  bootstrap: (signal?: AbortSignal) => getJson<Bootstrap>('/api/bootstrap', signal),
  state: (persona: string, signal?: AbortSignal) =>
    getJson<ShopperState>(`/api/state${query({ persona })}`, signal),
  session: (persona: string, sessionId: string, signal?: AbortSignal) =>
    getJson<SessionDetail>(`/api/sessions/${encodeURIComponent(sessionId)}${query({ persona })}`, signal),
  sql: (queryId: string, persona?: string, signal?: AbortSignal) =>
    getJson<SqlResult>(`/api/sql${query({ id: queryId, persona })}`, signal),
  architecture: (model?: string, signal?: AbortSignal) =>
    getJson<Architecture>(`/api/architecture${query({ model })}`, signal),
  evaluation: (signal?: AbortSignal) => getJson<EvaluationSummary>('/api/evaluation', signal),
  dream: (signal?: AbortSignal) => getJson<DreamStatus>('/api/dream', signal),
  startDreamRun: () => sendJson<unknown>('POST', '/api/dream/run', {}),
  restoreHistory: () => sendJson<{ started: boolean }>('POST', '/api/seed'),
  forget: (persona: string) =>
    sendJson<{ deleted_sessions: number; deleted_memories: number }>('POST', '/api/forget', { persona }),
  deleteMemory: (persona: string, entryId: string) =>
    sendJson<{ deleted: MemoryEntry | null }>('DELETE', `/api/memories/${encodeURIComponent(entryId)}${query({ persona })}`),
};

export interface ChatBody {
  persona: string;
  message: string;
  /** Omit to start a new conversation. */
  session_id?: string;
  memory: boolean;
  model?: string;
  /** Defaults to true on the backend. */
  evaluate?: boolean;
}

/**
 * Reads a text/event-stream response from a POST request. EventSource only supports GET,
 * so this uses fetch and a ReadableStream. Comment lines (keep-alives) are ignored.
 * The stream is read until the server closes it, so events after `done` (quality checks) arrive too.
 */
export async function streamEvents<E>(
  path: string,
  body: unknown,
  onEvent: (event: E) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  if (!res.body) throw new ApiError('The server did not return a stream.', res.status);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatch = (block: string) => {
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (data) onEvent(JSON.parse(data) as E);
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        dispatch(block);
        boundary = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatch(buffer);
  } catch (error) {
    if (signal?.aborted) return;
    throw error;
  }
}

export function streamChat(body: ChatBody, onEvent: (event: TurnStreamEvent) => void, signal?: AbortSignal) {
  return streamEvents<TurnStreamEvent>('/api/chat', body, onEvent, signal);
}
