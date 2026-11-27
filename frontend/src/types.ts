/*
 * API contract. Mirrors the FastAPI routes in app/main.py and the payloads built in
 * app/agent.py, app/stores.py, app/resources.py and app/catalogue.py.
 * New fields from the contract in REBUILD-BRIEF.md are optional here, so the app runs
 * against the backend before and after it changes. If a shape changes, change it here first.
 */

export type PersonaId = 'maya' | 'liam';

/** The two customer skins. "uk" is the default. */
export type SiteSkin = 'uk' | 'au';

export interface Persona {
  id: PersonaId | string;
  name: string;
  initials: string;
  tagline: string;
  location: string;
  kind: 'live' | 'history' | string;
  actor_id: string;
}

export interface ModelChoice {
  id: string;
  label: string;
  vendor: string;
}

export interface SqlQueryDescriptor {
  id: string;
  title: string;
  needs_actor: boolean;
}

/** A deep link into the Databricks workspace. kind is a short label such as "Lakebase" or "MLflow". */
export interface WorkspaceLink {
  label: string;
  url: string;
  kind: string;
}

export type Link = WorkspaceLink | null;

/** One step of the presenter guide, per shopper. */
export interface GuideStep {
  id: string;
  persona: PersonaId | string;
  title: string;
  action: 'chat' | 'scene' | 'dream' | 'forget' | string;
  /** The three visible beats of the introductory demo story. */
  chapter?: 'share' | 'return' | 'home';
  button_label?: string;
  requires?: string;
  conversation_label?: string;
  conversation_context?: string;
  prompt: string | null;
  new_conversation: boolean;
  /** null leaves the Memory switch as it is. */
  memory: boolean | null;
  say: string;
  watch: string;
}

export interface Bootstrap {
  viewer: string;
  app_name: string;
  workspace_host: string;
  personas: Persona[];
  models: ModelChoice[];
  default_model: string;
  dreamer_model: string;
  stores: { memory: string; sessions: string };
  sql_queries: SqlQueryDescriptor[];
  ready: boolean;
  mode: 'app' | 'local' | string;
  /* Added by the backend contract. Optional until the backend sends them. */
  site_default?: SiteSkin;
  evaluation_enabled?: boolean;
  guide?: GuideStep[];
  links?: Record<string, WorkspaceLink>;
}

export interface SetupLogItem {
  step: string;
  detail: string;
  ok: boolean;
  at: string | null;
}

export interface Health {
  status: 'ok' | 'starting' | 'error' | string;
  stores_ready: boolean;
  setup_error: string | null;
  setup_log: SetupLogItem[];
  catalogue: { source: string; rows: number; error: string | null };
  lakebase: { available: boolean; error: string | null };
  tracing: { enabled: boolean; detail?: string } & Record<string, unknown>;
  seed: Seed;
  pipeline: boolean;
  mode: 'app' | 'local' | string;
  uptime_s: number;
}

export interface Seed {
  status: string;
  detail: string;
}

/** One derived memory entry (a topic file addressed by path). */
export interface MemoryEntry {
  id: string;
  path: string;
  content: string;
  description: string;
  /** 'MANAGED_MEMORY_ENTRY_SOURCE_TYPE_DREAMER' for pipeline output, 'agent_tool' or '' for saves by the agent. */
  source_type: string;
  session_id: string | null;
  create_time: string | null;
  update_time: string | null;
}

export interface SessionSummary {
  session_id: string;
  title: string;
  /** 'seeded' (pre-loaded history) or 'chat' (a live conversation). Older stores may still hold 'comparison'. */
  kind: 'seeded' | 'chat' | 'comparison' | string;
  simulated_date: string | null;
  create_time: string | null;
  last_activity_time: string | null;
}

export interface ShopperState {
  persona: PersonaId | string;
  entries: MemoryEntry[];
  sessions: SessionSummary[];
  seed: Seed;
  fetched_at: string;
  /**
   * Entries that the last dreaming run touched for this shopper, keyed by path. "updated" means the
   * pipeline rewrote an entry the agent created. Always read it as `pipeline_touched ?? {}`.
   */
  pipeline_touched?: Record<string, 'created' | 'updated'>;
}

/** Raw session item data as the store holds it. Shape varies by type. */
export interface SessionItemData {
  type?: 'message' | 'function_call' | 'function_call_output' | string;
  role?: string;
  name?: string;
  call_id?: string;
  /** Usually a string. Message content can also be a list of typed parts. */
  content?: unknown;
  /** JSON string for function calls. */
  arguments?: unknown;
  /** JSON string for function call results. */
  output?: unknown;
  [key: string]: unknown;
}

export interface SessionItem {
  item_id: string;
  data: SessionItemData;
  create_time: string | null;
}

export interface SessionDetail {
  session_id: string;
  metadata: Record<string, string>;
  items: SessionItem[];
}

export interface Product {
  product_id: string;
  provider: string;
  product_name: string;
  cover_type: string;
  excess: number;
  monthly_premium: number;
  rating: number | null;
  summary: string;
  /** Feature flags. Only the keys for the product's vertical are present. */
  [feature: string]: unknown;
}

export interface ProductFilters {
  vertical?: string;
  state?: string;
  cover_type?: string;
  /** Number, or a string such as "750 (default, none given)". */
  excess?: number | string;
  must_have?: string[];
  max_monthly?: number;
}

export interface TurnMetrics {
  input_tokens: number;
  output_tokens: number;
  model_calls: number;
  tool_calls: number;
  latency_ms: number;
  memory_reads: number;
  memory_writes: number;
  index_entries: number;
  recalled?: number;
  questions: number;
}

/* ---- Server-sent events from POST /api/chat ---- */

export type StartEvent = {
  type: 'start';
  turn_id: string;
  session_id: string;
  memory: boolean;
  model: string;
  message: string;
};

export type StepEvent = {
  type: 'step';
  key: 'history' | 'index' | 'recall' | 'log' | string;
  target?: 'session_store' | 'memory_store' | string;
  title?: string;
  detail?: string;
  ms?: number;
  /** index: path and description. recall: path and score. */
  entries?: Array<{ path: string; description?: string; score?: number | null }>;
  /** Where the step happened (for example the Lakebase table view). */
  link?: Link;
  /** The same step as a span inside this turn's MLflow trace. Only openable once the turn is done. */
  trace_link?: Link;
};

export type MemoryReadEvent = {
  type: 'memory_read';
  op: 'recall' | 'search' | 'fetch';
  paths: string[];
  query?: string;
};

export type ModelEvent = {
  type: 'model';
  n: number;
  ms: number;
  input_tokens: number;
  output_tokens: number;
  tool_calls: number;
  model?: string;
  title?: string;
  target?: string;
  link?: Link;
  trace_link?: Link;
};

export type ToolEvent = {
  type: 'tool';
  /** search_products, search_memory, fetch_memory, save_memory or delete_memory. */
  name: string;
  args: Record<string, unknown>;
  ms: number;
  /** 'catalogue' for product search, 'memory_store' for memory tools. */
  target: 'catalogue' | 'memory_store' | string;
  summary: string;
  title?: string;
  link?: Link;
  trace_link?: Link;
};

export type ProductsEvent = {
  type: 'products';
  vertical: string;
  filters: ProductFilters;
  products: Product[];
  match_count: number;
  over_budget_count: number;
  source: string;
};

export type MemoryEvent = {
  type: 'memory';
  op: 'created' | 'updated' | 'deleted';
  path: string;
  before: MemoryEntry | null;
  after: MemoryEntry | null;
  by: string;
};

export type AnswerEvent = {
  type: 'answer';
  text: string;
};

export type DoneEvent = {
  type: 'done';
  metrics: TurnMetrics;
  session_id: string;
  turn_id: string;
  trace_id: string | null;
  /** Link to the MLflow trace for this turn, when tracing is enabled. */
  trace_url?: string | null;
  /** For example "Recorded the MLflow trace". */
  title?: string;
  link?: Link;
};

/**
 * One quality check. A check is still running until a verdict arrives: passed, value, rationale or ms
 * fill in when its judge finishes. A check can also finish with passed null and value null, with a
 * rationale that says the check does not apply.
 */
export interface EvalCheck {
  name: string;
  label: string;
  /**
   * The state to render from. 'error' means the judge could not run or did not answer in time: it is shown muted,
   * with its rationale, and is not a failure of the answer. Older events may omit it; then passed and value decide.
   */
  state?: 'running' | 'passed' | 'failed' | 'not_applicable' | 'error';
  passed?: boolean | null;
  value?: string | null;
  rationale?: string | null;
  /** Null while the check is running. */
  ms?: number | null;
  /** Whether this verdict was written onto the turn's MLflow trace. */
  logged?: boolean;
}

/**
 * Quality checks. The backend sends several `running` events, one each time a judge finishes, and then one
 * `done` event. Each event carries the full list of checks as known at that moment.
 */
export type EvalRunningEvent = {
  type: 'eval';
  status: 'running';
  checks: EvalCheck[];
  link?: Link;
};

/** Quality checks finished, were skipped, or failed to run. Written onto the trace when logged is true. */
export type EvalDoneEvent = {
  type: 'eval';
  status: 'done' | 'skipped' | 'error';
  checks: EvalCheck[];
  logged: boolean;
  detail: string | null;
  ms: number | null;
  link?: Link;
};

export type EvalEvent = EvalRunningEvent | EvalDoneEvent;

export type ErrorEvent = {
  type: 'error';
  message: string;
};

/** Every event one POST /api/chat stream can carry. */
export type TurnStreamEvent =
  | StartEvent
  | StepEvent
  | MemoryReadEvent
  | ModelEvent
  | ToolEvent
  | ProductsEvent
  | MemoryEvent
  | AnswerEvent
  | DoneEvent
  | EvalEvent
  | ErrorEvent;

/* ---- Dreaming (memory pipeline) ---- */

/** Counters the pipeline reports for a run. Values are strings, and may be missing while a run is RUNNING. */
export interface PipelineRunStats {
  actors_processed?: string;
  actors_succeeded?: string;
  actors_failed?: string;
  actors_skipped?: string;
  actors_dispatched?: string;
  sessions_read?: string;
  entries_written?: string;
  entries_added?: string;
  entries_updated?: string;
  entries_deleted?: string;
  [key: string]: string | undefined;
}

/** A pipeline run from /api/2.0/agents/memory-pipelines/.../runs. The app adds run_id and the local fields. */
export interface PipelineRun {
  name: string;
  state: string;
  run_id?: string;
  /** RFC 3339 timestamp from the API. */
  create_time?: string | null;
  /** RFC 3339 timestamp from the API, present once the run has ended. */
  end_time?: string | null;
  /** The job's outcome as the backend reports it, for example SUCCESS. */
  job_status?: string | null;
  stats?: PipelineRunStats;
  trigger?: string;
  started_at?: number;
  finished_at?: number;
  elapsed_s?: number;
  [key: string]: unknown;
}

export interface DreamerPolicy {
  /** Whether the pipeline's policy is switched on. */
  enabled?: boolean;
  /** 'MANUAL_ONLY' today. Other values are shown as they arrive. */
  trigger?: string;
  model?: string;
  /** The plain-language steering text the dreamer model follows. */
  instructions?: string;
}

export interface PipelineInfo {
  name?: string;
  display_name?: string;
  memory_store?: string;
  session_store?: string;
  dreamer_policy?: DreamerPolicy;
  [key: string]: unknown;
}

export interface JobTask {
  task_key: string;
  life_cycle_state: string | null;
  result_state: string | null;
  /** Epoch milliseconds, as the Jobs API returns them. */
  start_time: number | null;
  end_time: number | null;
}

export interface JobRun {
  job_id: number;
  run_id: number;
  run_name: string;
  run_page_url: string | null;
  start_time: number | null;
  end_time: number | null;
  life_cycle_state: string | null;
  result_state: string | null;
  tasks: JobTask[];
}

export interface DiffChange {
  op: 'created' | 'updated' | 'deleted';
  path: string;
  before: MemoryEntry | null;
  after: MemoryEntry | null;
}

export interface DreamStatus {
  /** False on the local backend. The pipeline belongs to the deployed app's identity. */
  available: boolean;
  pipeline: PipelineInfo | null;
  current: PipelineRun | null;
  /** Per shopper id: 'maya' and 'liam'. Present after a run has finished. */
  diff: Record<string, DiffChange[]> | null;
  runs: PipelineRun[];
  job: JobRun | null;
  seed: Seed;
}

/* ---- Behind the scenes (SQL against Lakebase) ---- */

export interface SqlResult {
  id: string;
  title: string;
  sql: string;
  database: string | null;
  project: string | null;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  error: string | null;
  ms: number | null;
}

/* ---- Evaluation (MLflow runs) ---- */

export interface EvaluationMetric {
  name: string;
  label: string;
  passed: number;
  total: number;
  rate: number;
  /** Rows where the judge errored. Shown beside passed and total; not counted as failures. */
  errors?: number;
}

export interface EvaluationRun {
  run_id: string;
  name: string;
  label: string;
  memory: boolean | null;
  model: string | null;
  started_at: string | null;
  rows: number | null;
  metrics: EvaluationMetric[];
  url: string;
}

export interface EvaluationSummary {
  available: boolean;
  detail: string | null;
  experiment_url: string | null;
  dataset: { name: string; rows: number } | null;
  runs: EvaluationRun[];
  generated_at: number;
}

/* ---- Architecture inventory ---- */

export interface ArchResource {
  id: 'app' | 'gateway' | 'session_store' | 'memory_store' | 'lakebase' | 'pipeline'
    | 'catalogue' | 'warehouse' | 'identity' | 'source' | 'tracing' | 'judges' | 'evaluation' | string;
  group: 'Experience' | 'Reasoning' | 'Memory' | 'Data' | 'Quality' | string;
  kind: string;
  name: string;
  what: string;
  facts: string[];
  url: string | null;
  link_label: string;
  api?: string | null;
}

export interface Architecture {
  workspace_host: string;
  workspace_id: string | null;
  resources: ArchResource[];
  counts: {
    memory_entries: number | null;
    actors: number | null;
    sessions: number | null;
    session_items: number | null;
    error: string | null;
  };
  pipeline: {
    id: string | null;
    policy: Record<string, unknown>;
    runs: PipelineRun[];
    job: JobRun | null;
  };
  catalogue: { source: string; rows: number; error: string | null };
  generated_at: number;
}
