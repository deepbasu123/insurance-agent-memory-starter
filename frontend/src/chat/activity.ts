import { formatSeconds, plural } from '../lib/format';
import type { DiffChange, DreamStatus, EvalCheck, JobTask, MemoryEvent, TurnStreamEvent, WorkspaceLink } from '../types';
import { checkFinished, type TurnState } from './chatState';

/*
 * Turns the stream events of one turn into the rows of its "Behind the scenes" block.
 * Pure functions only, so the rendering stays a plain mapping.
 */

export type RowKind =
  | 'history'
  | 'index'
  | 'memoryOff'
  | 'recall'
  | 'read'
  | 'model'
  | 'tool'
  | 'memory'
  | 'log'
  | 'step'
  | 'trace'
  | 'quality'
  | 'error';

export type RowTone = 'done' | 'running' | 'error' | 'muted';

export type EvalStatus = 'running' | 'done' | 'skipped' | 'error';

export type CheckState = 'pass' | 'fail' | 'na' | 'error' | 'running';

export interface CheckView {
  name: string;
  label: string;
  state: CheckState;
  value: string | null;
  rationale: string | null;
  ms: number | null;
  logged: boolean | null;
}

export interface ActivityRow {
  key: string;
  kind: RowKind;
  title: string;
  detail: string | null;
  ms: number | null;
  link: WorkspaceLink | null;
  /** The step as a span in the turn's MLflow trace. Only openable once the turn has finished. */
  spanLink: WorkspaceLink | null;
  tone: RowTone;
  /** Memory paths read by this step, from recall, search or fetch. */
  paths: string[];
  entries: Array<{ path: string; description: string | null; score: number | null }>;
  tool: { name: string; args: Record<string, unknown>; summary: string } | null;
  model: { id: string | null; n: number; input: number; output: number; toolCalls: number } | null;
  /** Memory changes made by a save or delete tool call, shown as the expandable diff. */
  memory: MemoryEvent[];
  checks: CheckView[];
  evalStatus: EvalStatus | null;
  logged: boolean;
}

const MEMORY_TOOLS = new Set(['save_memory', 'delete_memory']);
/** Row kinds that describe the turn rather than a step of work. They are left out of the step count. */
const NOT_A_STEP = new Set<RowKind>(['trace', 'quality', 'memoryOff', 'error']);

const TOOL_TITLE: Record<string, string> = {
  search_products: 'Searched the catalogue',
  search_memory: 'Searched memory',
  fetch_memory: 'Read a memory entry',
  save_memory: 'Saved to memory',
  delete_memory: 'Deleted from memory',
};

export function toolTitle(name: string): string {
  if (TOOL_TITLE[name]) return TOOL_TITLE[name];
  const words = name.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Tool call';
}

const EMPTY_ROW = {
  detail: null,
  ms: null,
  link: null,
  spanLink: null,
  tone: 'done' as RowTone,
  paths: [] as string[],
  entries: [] as ActivityRow['entries'],
  tool: null,
  model: null,
  memory: [] as MemoryEvent[],
  checks: [] as CheckView[],
  evalStatus: null,
  logged: false,
};

/** The time to the last verdict: the slowest check. The judges run in parallel, so this is what the reader waits for. */
function lastVerdictMs(checks: CheckView[]): number | null {
  const times = checks.map((check) => check.ms ?? 0).filter((ms) => ms > 0);
  return times.length > 0 ? Math.max(...times) : null;
}

/** The render state of one check. The backend's state field decides; older events fall back to passed and value. */
function checkState(check: EvalCheck): CheckState {
  switch (check.state) {
    case 'passed':
      return 'pass';
    case 'failed':
      return 'fail';
    case 'not_applicable':
      return 'na';
    case 'error':
      return 'error';
    case 'running':
      return 'running';
    default:
      if (!checkFinished(check)) return 'running';
      return check.passed === true ? 'pass' : check.passed === false ? 'fail' : 'na';
  }
}

function checkView(check: EvalCheck): CheckView {
  return {
    name: check.name,
    label: check.label,
    state: checkState(check),
    value: check.value ?? null,
    rationale: check.rationale ? check.rationale : null,
    ms: check.ms ?? null,
    logged: check.logged ?? null,
  };
}

/** Builds the rows of one turn, in arrival order. Memory memory events fold into the save or delete row they belong to. */
export function buildRows(events: TurnStreamEvent[], memory: boolean, streamEnded = false): ActivityRow[] {
  const rows: ActivityRow[] = [];
  let counter = 0;
  const add = (partial: Pick<ActivityRow, 'kind' | 'title'> & Partial<ActivityRow>): ActivityRow => {
    counter += 1;
    const row: ActivityRow = { ...EMPTY_ROW, key: `row-${counter}`, ...partial, paths: partial.paths ?? [], entries: partial.entries ?? [], memory: partial.memory ?? [], checks: partial.checks ?? [] };
    rows.push(row);
    return row;
  };
  let memoryOffShown = false;
  let quality: ActivityRow | null = null;

  for (const event of events) {
    const last = rows[rows.length - 1];
    switch (event.type) {
      case 'step': {
        if (event.key === 'history') {
          add({ kind: 'history', title: event.title || 'Session store read', detail: event.detail || null, ms: event.ms ?? null, link: event.link ?? null, spanLink: event.trace_link ?? null });
          if (!memory && !memoryOffShown) {
            memoryOffShown = true;
            add({ kind: 'memoryOff', title: 'Memory is off: nothing recalled, nothing saved', tone: 'muted' });
          }
        } else if (event.key === 'index') {
          if (memory) {
            add({
              kind: 'index',
              title: event.title || 'Memory index injected',
              detail: event.detail || null,
              ms: event.ms ?? null,
              link: event.link ?? null,
              spanLink: event.trace_link ?? null,
              entries: (event.entries ?? []).map((entry) => ({ path: entry.path, description: entry.description ?? null, score: null })),
            });
          }
        } else if (event.key === 'recall') {
          add({
            kind: 'recall',
            title: event.title || 'Hybrid recall',
            detail: event.detail || null,
            ms: event.ms ?? null,
            link: event.link ?? null,
            spanLink: event.trace_link ?? null,
            paths: (event.entries ?? []).map((entry) => entry.path),
            entries: (event.entries ?? []).map((entry) => ({ path: entry.path, description: entry.description ?? null, score: entry.score ?? null })),
          });
        } else if (event.key === 'log') {
          add({ kind: 'log', title: event.title || 'Session store write', detail: event.detail || null, ms: event.ms ?? null, link: event.link ?? null, spanLink: event.trace_link ?? null });
        } else {
          add({ kind: 'step', title: event.title || event.key, detail: event.detail || null, ms: event.ms ?? null, link: event.link ?? null, spanLink: event.trace_link ?? null });
        }
        break;
      }

      case 'memory_read': {
        const title = event.op === 'recall' ? 'Memory recalled' : event.op === 'search' ? 'Memory searched' : 'Memory fetched';
        if (last && (last.kind === 'recall' || last.kind === 'tool')) {
          last.paths = Array.from(new Set([...last.paths, ...event.paths]));
        } else {
          add({ kind: 'read', title, paths: event.paths });
        }
        break;
      }

      case 'model': {
        add({
          kind: 'model',
          title: event.title || `Model call ${event.n}`,
          detail: event.model ?? null,
          ms: event.ms ?? null,
          link: event.link ?? null,
          spanLink: event.trace_link ?? null,
          model: { id: event.model ?? null, n: event.n, input: event.input_tokens, output: event.output_tokens, toolCalls: event.tool_calls },
        });
        break;
      }

      case 'tool': {
        add({
          kind: 'tool',
          title: event.title || toolTitle(event.name),
          detail: event.summary || null,
          ms: event.ms ?? null,
          link: event.link ?? null,
          spanLink: event.trace_link ?? null,
          tool: { name: event.name, args: event.args ?? {}, summary: event.summary ?? '' },
        });
        break;
      }

      case 'memory': {
        if (last && last.kind === 'tool' && last.tool && MEMORY_TOOLS.has(last.tool.name) && last.memory.length === 0) {
          last.memory = [event];
        } else {
          const title = event.op === 'created' ? 'Memory saved' : event.op === 'updated' ? 'Memory updated' : 'Memory deleted';
          add({ kind: 'memory', title, detail: event.path, memory: [event] });
        }
        break;
      }

      case 'done': {
        const link = event.link ?? (event.trace_url ? { label: 'MLflow trace', url: event.trace_url, kind: 'MLflow' } : null);
        if (link || event.trace_id) {
          add({ kind: 'trace', title: event.title || 'Trace recorded', link });
        } else {
          add({ kind: 'trace', title: 'No trace for this turn', tone: 'muted' });
        }
        break;
      }

      case 'eval': {
        const checks = event.checks.map(checkView);
        if (event.status === 'running') {
          if (!quality) {
            quality = add({ kind: 'quality', title: 'Quality checks', tone: 'running', evalStatus: 'running', checks, ms: lastVerdictMs(checks), link: event.link ?? null });
          } else {
            quality.checks = checks;
            quality.ms = lastVerdictMs(checks);
            quality.link = event.link ?? quality.link;
          }
        } else {
          const status: EvalStatus = event.status;
          const title =
            status === 'done' ? 'Quality checks' : status === 'skipped' ? 'Quality checks skipped' : 'Quality checks did not run';
          const tone: RowTone = status === 'done' ? 'done' : status === 'skipped' ? 'muted' : 'error';
          const detail =
            status === 'done'
              ? event.logged
                ? 'Written to the trace'
                : 'Not written to the trace'
              : event.detail || null;
          if (!quality) {
            quality = add({ kind: 'quality', title, tone, evalStatus: status, checks, logged: event.logged, detail, ms: lastVerdictMs(checks), link: event.link ?? null });
          } else {
            quality.title = title;
            quality.tone = tone;
            quality.evalStatus = status;
            quality.checks = checks;
            quality.logged = event.logged;
            quality.detail = detail;
            quality.ms = lastVerdictMs(checks);
            quality.link = event.link ?? quality.link;
          }
        }
        break;
      }

      case 'error':
        add({ kind: 'error', title: 'The turn stopped', detail: event.message, tone: 'error' });
        break;

      default:
        // start, answer and products are not activity rows. The message and its result cards show them.
        break;
    }
  }
  // The stream closed before the judges reported: say so, rather than leave the checks spinning.
  if (streamEnded && quality && quality.evalStatus === 'running') {
    quality.evalStatus = 'skipped';
    quality.title = 'Quality checks did not finish';
    quality.tone = 'muted';
    quality.detail = 'The connection closed before the checks finished.';
    quality.checks = quality.checks.map((check) => (check.state === 'running' ? { ...check, state: 'error' as CheckState } : check));
  }
  return rows;
}

/** The label for the working row: what the turn is waiting on next. */
export function expectedNext(events: TurnStreamEvent[], memory: boolean): string {
  const last = events[events.length - 1];
  if (!last) return 'Loading the conversation';
  switch (last.type) {
    case 'start':
      return 'Reading the session store';
    case 'step':
      if (last.key === 'history') return memory ? 'Reading the memory index' : 'Calling the model';
      if (last.key === 'index') return 'Recalling memory';
      if (last.key === 'recall') return 'Calling the model';
      if (last.key === 'log') return 'Recording the trace';
      return 'Working';
    case 'model':
      return last.tool_calls > 0 ? 'Running a tool' : 'Writing the answer';
    case 'tool':
    case 'memory_read':
    case 'memory':
    case 'products':
      return 'Calling the model';
    case 'answer':
      return 'Saving the conversation';
    case 'eval':
      return 'Checking the answer';
    default:
      return 'Working';
  }
}

export interface TurnSummary {
  steps: number;
  modelCalls: number;
  memoryReads: number;
  ms: number | null;
  text: string;
}

/** "7 steps, 2 model calls, 3 memory reads, 4.1 s", from the backend metrics where it sent them. */
export function summarise(rows: ActivityRow[], turn: TurnState): TurnSummary {
  const steps = rows.filter((row) => !NOT_A_STEP.has(row.kind)).length;
  const modelCalls = turn.metrics?.model_calls ?? rows.filter((row) => row.kind === 'model').length;
  const memoryReads =
    turn.metrics?.memory_reads ?? rows.filter((row) => row.kind === 'recall' || row.kind === 'read').length;
  const ms =
    turn.metrics?.latency_ms ?? (turn.finishedAt !== null ? turn.finishedAt - turn.startedAt : null);
  const text = [
    plural(steps, 'step', 'steps'),
    plural(modelCalls, 'model call', 'model calls'),
    plural(memoryReads, 'memory read', 'memory reads'),
    ms !== null ? formatSeconds(ms) : null,
  ]
    .filter(Boolean)
    .join(', ');
  return { steps, modelCalls, memoryReads, ms, text };
}

/* ---- Background memory pipeline ---- */

const TASK_TITLE: Record<string, string> = {
  discover_actors: 'Found shoppers with new conversations',
  for_each_actor: "Distilled each shopper's conversations into memory",
  finalize: 'Tidied up and saved a checkpoint',
};

/** The same tasks while they are still to come or in flight. */
const TASK_TITLE_PENDING: Record<string, string> = {
  discover_actors: 'Find shoppers with new conversations',
  for_each_actor: "Distil each shopper's conversations into memory",
  finalize: 'Tidy up and save a checkpoint',
};

const TERMINAL_LIFE_CYCLE = new Set(['TERMINATED', 'SKIPPED', 'INTERNAL_ERROR']);
/** A task that has not started because an earlier one is still running. */
const WAITING_LIFE_CYCLE = new Set(['BLOCKED', 'PENDING', 'QUEUED', 'WAITING_FOR_RETRY']);
/** The order the job runs its tasks in. The API lists them in no fixed order. */
const TASK_ORDER = ['discover_actors', 'for_each_actor', 'finalize'];

/** The job's tasks in the order they run. */
export function orderedTasks(tasks: JobTask[]): JobTask[] {
  const rank = (task: JobTask) => {
    const index = TASK_ORDER.indexOf(task.task_key);
    return index === -1 ? TASK_ORDER.length : index;
  };
  return [...tasks].sort((left, right) => rank(left) - rank(right));
}

export interface PipelineRowView {
  key: string;
  kind: 'start' | 'task' | 'finish' | 'change' | 'notice';
  title: string;
  detail: string | null;
  taskKey: string | null;
  tone: RowTone;
  ms: number | null;
  link: WorkspaceLink | null;
  change: DiffChange | null;
}

function taskTone(task: JobTask): RowTone {
  if (task.life_cycle_state && WAITING_LIFE_CYCLE.has(task.life_cycle_state)) return 'muted';
  if (!task.life_cycle_state || !TERMINAL_LIFE_CYCLE.has(task.life_cycle_state)) return 'running';
  return task.result_state === 'SUCCESS' ? 'done' : 'error';
}

function taskMs(task: JobTask): number | null {
  if (!task.start_time || !task.end_time || task.end_time < task.start_time) return null;
  return task.end_time - task.start_time;
}

const CHANGE_TITLE: Record<DiffChange['op'], string> = {
  created: 'Created',
  updated: 'Updated',
  deleted: 'Deleted',
};

/**
 * The rows of one pipeline block. `run` is the run this block follows (null until the server reports it).
 * A run that refused to start shows the server's message on one muted row.
 */
export function pipelineRows(
  dream: DreamStatus | null,
  runName: string | null,
  result: string | null,
  persona: string,
  error: string | null,
  memoryLink: WorkspaceLink | null,
  runLink: WorkspaceLink | null = null,
): PipelineRowView[] {
  const base = { detail: null, taskKey: null, ms: null, link: null, change: null };
  if (error !== null) {
    return [{ ...base, key: 'refused', kind: 'notice', title: 'The run did not start here', detail: error, tone: 'muted' }];
  }
  const rows: PipelineRowView[] = [];
  const job = dream?.job ?? null;
  const current = dream?.current ?? null;
  const following = runName !== null && current !== null && current.name === runName;

  rows.push({
    ...base,
    key: 'start',
    kind: 'start',
    title: 'Started a serverless job that reads new conversations',
    tone: job ? 'done' : 'running',
    link: runLink,
  });

  for (const task of orderedTasks(job?.tasks ?? [])) {
    const tone = taskTone(task);
    rows.push({
      ...base,
      key: `task-${task.task_key}`,
      kind: 'task',
      title: (tone === 'done' ? TASK_TITLE : TASK_TITLE_PENDING)[task.task_key] ?? task.task_key.replace(/_/g, ' '),
      detail: tone === 'muted' ? 'Waiting for the task before it' : null,
      taskKey: task.task_key,
      tone,
      ms: taskMs(task),
    });
  }

  if (result !== null && following) {
    const stats = current?.stats ?? {};
    const parts = [
      stats.sessions_read !== undefined ? plural(Number(stats.sessions_read), 'session read', 'sessions read') : null,
      stats.entries_added !== undefined ? plural(Number(stats.entries_added), 'entry added', 'entries added') : null,
      stats.entries_updated !== undefined ? plural(Number(stats.entries_updated), 'entry updated', 'entries updated') : null,
      stats.entries_deleted !== undefined ? plural(Number(stats.entries_deleted), 'entry deleted', 'entries deleted') : null,
    ].filter(Boolean);
    const succeeded = result === 'SUCCEEDED';
    rows.push({
      ...base,
      key: 'finish',
      kind: 'finish',
      title: succeeded ? 'Run finished' : `Run ended as ${result.toLowerCase()}`,
      detail: parts.length > 0 ? parts.join(', ') : null,
      tone: succeeded ? 'done' : 'error',
      ms: typeof current?.elapsed_s === 'number' ? current.elapsed_s * 1000 : null,
      link: runLink,
    });

    if (succeeded) {
      if (dream?.diff == null) {
        rows.push({ ...base, key: 'diff-wait', kind: 'notice', title: 'Looking for the memory changes', tone: 'running' });
      } else {
        const changes = dream.diff[persona] ?? [];
        if (changes.length === 0) {
          rows.push({ ...base, key: 'no-changes', kind: 'notice', title: 'No changes to this shopper’s memory in this run', tone: 'muted' });
        }
        for (const change of changes) {
          const entry = change.after ?? change.before;
          rows.push({
            ...base,
            key: `change-${change.op}-${change.path}`,
            kind: 'change',
            title: `${CHANGE_TITLE[change.op]} ${change.path}`,
            detail: entry?.description || null,
            tone: change.op === 'deleted' ? 'error' : 'done',
            link: memoryLink,
            change,
          });
        }
      }
    }
  }
  return rows;
}
