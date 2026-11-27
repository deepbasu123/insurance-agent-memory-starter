/*
 * Editable copy for the Demo and Architecture pages. Keep it data-driven so it can be
 * revised after fact-checking without touching components.
 *
 * Every claim here was checked against the official Databricks documentation, the two
 * 20 October 2026 Databricks blog posts, or the live deployment. Notes sit next to the
 * claims that rely on the live deployment rather than on the docs.
 */

export interface WhyCard {
  title: string;
  body: string;
  /** Where the presenter can show it in this app. Rendered as a quiet "See it:" line. */
  see: string;
}

export const WHY_HEADING = 'Why it is built this way';
export const WHY_SUBLINE = 'Six properties of the design, each one visible somewhere in this app.';

/** Verified against the Agent memory and memory pipeline docs, except where noted in the card text. */
export const WHY_CARDS: WhyCard[] = [
  {
    title: 'Memory you can open',
    // The docs name Lakebase Postgres as the backing store (access is documented through the SDK, REST and CLI).
    // Reading the rows with SQL is what this deployment does: the SQL sheet and the Lakebase table view.
    body: 'Each store is backed by a Postgres database in a Lakebase project inside your workspace. In this demo, conversations and memory entries are rows that the app and the Lakebase table view read with plain SQL.',
    see: 'Rail, What memory holds: See the rows, and the Lakebase link beside it',
  },
  {
    title: 'Tidied as a whole, in the background',
    body: 'The pipeline works per shopper with all of their conversations and existing memory in view. It distils new facts, merges entries that overlap, splits ones that grow too large and replaces facts that newer conversations contradict. It runs on demand, about every 24 hours, or as conversations accumulate.',
    see: 'Guide step 8, A shopper with history: memory the pipeline built from 7 conversations',
  },
  {
    title: 'Plain files and a plain-language policy',
    body: 'Memory is topic files addressed by path, each with a one-line description. Entries are plain text that can be read, updated or deleted. Instructions written in plain language tell the pipeline what to keep and how to organise it, and the next run follows them.',
    see: 'Rail, What memory holds: open any entry to read the file',
  },
  {
    // Verified: the Agent memory docs state that search combines full-text (BM25) and semantic
    // matching. The live database shows both on one table: a lakebase_bm25 index on
    // content_tsvector and pgvector embeddings in content_vector (see the SQL sheet).
    title: 'Keyword and meaning in one search',
    body: 'Recall combines full-text (BM25) and semantic matching in one search. In this deployment both sit on the same Postgres table, so an exact term such as a postcode or a provider name and a loosely phrased question can each find the right entry.',
    see: 'SQL sheet, How memory is stored for hybrid search',
  },
  {
    title: 'The model is a setting, for the agent and for the pipeline',
    body: 'Both call their model through Unity Gateway. Switch the agent between Claude, GPT, Gemini and Llama in the header and the same memory keeps working. The pipeline’s model is a setting too.',
    see: 'Demo bar, Model picker',
  },
  {
    // Verified on the deployed app: the MLflow experiment has a Unity Catalog trace location
    // (the configured catalog/schema, tables agent_otel_*), and spans from deployed turns
    // were read back from it. This holds for this deployment, where MLFLOW_EXPERIMENT_ID is set.
    title: 'Traced and governed in one place',
    body: 'Each turn writes one MLflow trace to Unity Catalog tables: the index load, the recall search, every model call with token counts and every memory tool call. The app, its identity, the model service, the stores and the product table sit in one workspace, and access is a grant to one service principal.',
    see: 'Any turn: the Trace link on a step, or the row Recorded the MLflow trace',
  },
];

/** The documented pipeline stages, plus this app's configuration (app/config.py, app/stores.py). */
export const DREAM_STEPS: string[] = [
  'A run starts when you start it, on a schedule about every 24 hours, or as conversations accumulate. Each run is a serverless job.',
  'For each shopper, the run processes all sessions since that shopper’s last successful run. Each shopper has its own checkpoint, so a run reads only what is new.',
  'Distil: an LLM extracts durable facts from the new conversations.',
  'Merge: the new facts are deduplicated and merged into topic-based memory entries under the same shopper.',
  'Maintain: entries that overlap are merged, and entries that grow too large are split.',
  // Verified: the "add memory to an existing agent" tutorial in the docs says the pipeline reads
  // user and assistant messages and skips all other items, such as tool calls and tool results.
  'The pipeline reads the user and assistant messages and skips tool items.',
];

export interface ResearchResult {
  id: string;
  heading: string;
  headline: string;
  headlineLabel: string;
  facts: string[];
}

export interface SourceLink {
  label: string;
  href: string;
}

/** Published results. These are research benchmark figures, not measurements from this demo. */
export const RESEARCH = {
  label: 'Published by Databricks AI Research, 20 October 2026',
  caveat: 'These are research benchmark results, not measurements from this demo.',
  results: [
    {
      id: 'enterprise',
      heading: 'Databricks Internal Memory Benchmark',
      headline: '22.3% to 68.4%',
      headlineLabel: 'pass rate without memory, then with MemCurrent',
      facts: ['31% fewer tokens', '26% faster'],
    },
    {
      id: 'recall',
      heading: 'LoCoMo, LongMemEval and ConvoMem',
      headline: '88.1% vs 87.8%',
      headlineLabel: 'average accuracy, MemCurrent vs full context',
      facts: ['About 12x fewer input tokens', '8.4K vs 103K input tokens per question'],
    },
    {
      id: 'ablation',
      heading: 'Extraction ablation, derived memory only',
      headline: '66.1%',
      headlineLabel: 'with both online tools and offline dreaming',
      facts: ['Online tools only: 53.9%', 'Offline dreaming only: 63.5%'],
    },
  ] as ResearchResult[],
};

/** Preview status and cost. The first sentence and the cost sentences match the Agent memory docs. */
export const PREVIEW_NOTE = {
  text: 'Agent Memory, Agent Sessions and memory pipelines are in Beta. During the preview you pay for the Lakebase database that holds the stores, plus serverless compute and model calls for pipeline runs. Pricing can change as the preview progresses.',
  link: {
    label: 'Agent memory documentation',
    href: 'https://docs.databricks.com/aws/en/agents/agent-memory/managed-memory',
  } as SourceLink,
};

/** Shown at the bottom of the Architecture page. Every link opens in a new tab. */
export const SOURCES: SourceLink[] = [
  {
    label: 'MemCurrent: designing persistent memory for production agents (Databricks AI Research)',
    href: 'https://www.databricks.com/blog/memcurrent-designing-persistent-memory-production-agents',
  },
  {
    label: 'Introducing Agent Memory on Databricks',
    href: 'https://www.databricks.com/blog/introducing-agent-memory-databricks',
  },
  {
    label: 'Agent memory and sessions overview',
    href: 'https://docs.databricks.com/aws/en/agents/custom-agents/stateful-agents',
  },
  {
    label: 'Agent memory',
    href: 'https://docs.databricks.com/aws/en/agents/agent-memory/managed-memory',
  },
  {
    label: 'Agent sessions',
    href: 'https://docs.databricks.com/aws/en/agents/agent-memory/managed-sessions',
  },
  {
    label: 'Agent memory pipelines',
    href: 'https://docs.databricks.com/aws/en/agents/agent-memory/memory-pipelines',
  },
  {
    label: 'Store permissions',
    href: 'https://docs.databricks.com/aws/en/agents/agent-memory/store-permissions',
  },
];
