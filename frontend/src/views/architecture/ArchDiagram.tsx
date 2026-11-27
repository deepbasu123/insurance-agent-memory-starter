import { useId, useState, type KeyboardEvent } from 'react';
import { Activity, ArrowDownToLine, ArrowUpRight, Braces, CheckCheck, Database, ExternalLink, GitBranch, Layers, ShieldCheck, Table2, UserRound, Waypoints, Workflow, X } from 'lucide-react';
import databricksMark from '../../assets/databricks-mark.svg';
import { DiagramMotion, FlowDot } from '../../components/diagrams/DiagramMotion';
import type { ArchResource } from '../../types';
import styles from './ArchDiagram.module.css';

type Flow = 'all' | 'turn' | 'dream';
type Icon = typeof Database;
interface Node { x: number; y: number; w: number; h: number; title: string; sub: string; icon: Icon; }
const NODES: Record<string, Node> = {
  app: { x: 232, y: 146, w: 464, h: 108, title: 'Databricks Apps', sub: 'React + FastAPI · agent tools + cached product search', icon: Layers },
  gateway: { x: 800, y: 146, w: 260, h: 130, title: 'Unity Gateway', sub: 'Unity Catalog model services', icon: Waypoints },
  session_store: { x: 256, y: 414, w: 208, h: 112, title: 'Session store', sub: 'Messages + tool calls + results', icon: Database },
  memory_store: { x: 488, y: 414, w: 208, h: 112, title: 'Memory store', sub: 'Topic files · BM25 + pgvector', icon: Database },
  warehouse: { x: 800, y: 340, w: 260, h: 88, title: 'SQL warehouse', sub: 'Loads catalogue into the app cache', icon: Database },
  catalogue: { x: 800, y: 516, w: 260, h: 88, title: 'Product catalogue', sub: 'Governed Delta table', icon: Table2 },
  pipeline: { x: 256, y: 656, w: 440, h: 92, title: 'Memory pipeline', sub: 'Serverless job · distil, merge, tidy', icon: Workflow },
};
const EDGES = [
  { id: 'shopper-app', from: 'shopper', to: 'app', d: 'M168 200 H232', lane: 'turn', both: true },
  { id: 'app-gateway', from: 'app', to: 'gateway', d: 'M696 184 H800', lane: 'turn', both: true, label: 'Reason', x: 748, y: 171 },
  { id: 'app-stores', from: 'app', to: 'lakebase', d: 'M460 254 V336', lane: 'turn', both: true, label: 'Session + memory APIs', x: 472, y: 300, start: true },
  { id: 'app-warehouse', from: 'app', to: 'warehouse', d: 'M680 254 V292 H930 V340', lane: 'load', label: 'Load catalogue', x: 808, y: 315 },
  { id: 'warehouse-catalogue', from: 'warehouse', to: 'catalogue', d: 'M1030 428 V516', lane: 'load', label: 'SQL read', x: 1018, y: 456, end: true },
  { id: 'sessions-pipeline', from: 'session_store', to: 'pipeline', d: 'M304 526 V656', lane: 'dream', label: 'Read new sessions', x: 314, y: 609, start: true },
  { id: 'pipeline-memory', from: 'pipeline', to: 'memory_store', d: 'M648 656 V526', lane: 'dream', label: 'Update memory', x: 638, y: 609, end: true },
  { id: 'pipeline-gateway', from: 'pipeline', to: 'gateway', d: 'M696 704 H1092 V216 H1060', lane: 'dream', label: 'Call dreamer model', x: 888, y: 692 },
] as const;
const SUPPORT: { id: string; title: string; sub: string; icon: Icon }[] = [
  { id: 'source', title: 'Workspace files', sub: 'Deploy agent code + UI', icon: Braces },
  { id: 'identity', title: 'App identity', sub: 'Store ownership + job run-as', icon: ShieldCheck },
  { id: 'tracing', title: 'MLflow tracing', sub: 'Spans, timing + token counts', icon: Activity },
  { id: 'judges', title: 'Quality checks', sub: 'Verdicts after each answer', icon: CheckCheck },
  { id: 'trace_tables', title: 'Trace tables', sub: 'Delta tables in Unity Catalog', icon: Table2 },
];
const LIVE = new Set(['shopper', 'app', 'gateway', 'lakebase', 'session_store', 'memory_store']);
const DREAM = new Set(['lakebase', 'session_store', 'memory_store', 'pipeline', 'gateway']);
const FLOW_TEXT: Record<Flow, string> = {
  all: 'The app recalls memory, calls the model and searches its cached product catalogue. Background jobs turn saved conversations into durable memory.',
  turn: 'A shopper turn loads the session, recalls relevant memory, calls the selected model and searches the cached product catalogue. The app saves the conversation and any memory updates.',
  dream: 'The memory pipeline reads new sessions, calls its dreamer model through Unity Gateway, then merges durable facts into the memory store.',
};

/** Live resource details sit beside an intentionally simplified runtime topology. */
export function ArchDiagram({ resources }: { resources: ArchResource[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [flow, setFlow] = useState<Flow>('all');
  const id = useId().replace(/:/g, '');
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  const selectedResource = selected ? byId.get(selected) : undefined;
  const has = (key: string) => key === 'shopper' || byId.has(key);
  const muted = (key: string) => flow === 'turn' ? !LIVE.has(key) : flow === 'dream' ? !DREAM.has(key) : false;
  const choose = (key: string) => setSelected((current) => current === key ? null : key);
  const keys = (event: KeyboardEvent<SVGGElement>, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(key); }
  };
  const renderNode = (key: string) => {
    const n = NODES[key];
    const resource = byId.get(key);
    if (!resource) return null;
    const NodeIcon = n.icon;
    const name = key === 'catalogue' ? resource.name.split('.').at(-1) : resource.name;
    const dreamer = resource.facts.find((fact) => fact.startsWith('Dreaming model '))?.slice('Dreaming model '.length);
    return <g key={key} role="button" tabIndex={0} aria-label={`${n.title}: ${resource.name}`} aria-pressed={selected === key}
      className={styles.node} data-selected={selected === key} data-muted={muted(key)} data-app={key === 'app'} data-pipeline={key === 'pipeline'}
      onClick={() => choose(key)} onKeyDown={(event) => keys(event, key)}>
      <title>{resource.name}</title>
      <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={12} className={styles.nodeRect} />
      {key === 'app' ? <image href={databricksMark} x={n.x + 20} y={n.y + 17} width={21} height={23} /> : <NodeIcon x={n.x + 20} y={n.y + 19} width={19} height={19} className={styles.nodeIcon} aria-hidden="true" />}
      <text x={n.x + 50} y={n.y + 33} className={styles.nodeTitle}>{n.title}</text>
      <text x={n.x + 20} y={n.y + 57} className={styles.nodeSub}>{n.sub}</text>
      <text x={n.x + 20} y={key === 'gateway' ? n.y + 84 : n.y + n.h - 15} className={styles.nodeName}>{key === 'gateway' ? `Chat: ${name}` : name}</text>
      {key === 'gateway' && dreamer ? <text x={n.x + 20} y={n.y + 108} className={styles.nodeName}>Dream: {dreamer}</text> : null}
      <ArrowUpRight x={n.x + n.w - 27} y={n.y + 15} width={12} height={12} className={styles.inspectIcon} aria-hidden="true" />
    </g>;
  };
  const lakebase = byId.get('lakebase');
  return <div className={styles.root} onKeyDown={(event) => { if (event.key === 'Escape') setSelected(null); }}>
    <div className={styles.toolbar}>
      <div className={styles.flowTabs} role="group" aria-label="Show an architecture flow">
        {([['all', 'Overview'], ['turn', 'Shopper turn'], ['dream', 'Memory dreaming']] as const).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={flow === key} onClick={() => setFlow(key)}><span className={styles.tabDot} data-flow={key} />{label}</button>)}
      </div>
      <span className={styles.inspectHint}><ArrowDownToLine size={13} aria-hidden="true" />Select a service to inspect</span>
    </div>
    <p className={styles.flowText} aria-live="polite">{FLOW_TEXT[flow]}</p>
    <DiagramMotion><div className={styles.diagramWrap} tabIndex={0} role="region" aria-label="Interactive architecture diagram. Scroll horizontally on small screens.">
      <svg className={styles.diagram} viewBox="0 0 1120 794" role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`}>
        <title id={`${id}-title`}>Databricks shopper agent and memory architecture</title>
        <desc id={`${id}-desc`}>The shopper uses a custom agent in Databricks Apps. It calls Unity Gateway model services, loads a governed product table through a serverless SQL warehouse for cached product searches, and reads and writes managed session and memory stores backed by separate Lakebase Postgres databases. A background serverless memory job reads sessions, calls its dreamer model through Unity Gateway, and updates memory. Choose any service for live resource details.</desc>
        <defs>
          {(['turn', 'dream', 'load'] as const).map((lane) => <marker key={lane} id={`${id}-${lane}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className={lane === 'turn' ? styles.turnArrow : lane === 'dream' ? styles.dreamArrow : styles.loadArrow} /></marker>)}
        </defs>
        <rect x={200} y={20} width={908} height={752} rx={18} className={styles.workspace} />
        <image href={databricksMark} x={232} y={42} width={25} height={28} />
        <text x={269} y={61} className={styles.workspaceTitle}>Databricks workspace</text>
        <text x={1076} y={59} textAnchor="end" className={styles.workspaceMeta}>SERVERLESS COMPUTE + GOVERNED SERVICES</text>
        <path d="M224 91 H1084" className={styles.rule} />
        <text x={232} y={121} className={styles.laneLabel}>01 / INTERACTIVE EXPERIENCE</text>
        {lakebase ? <g className={styles.lakebaseGroup} data-muted={muted('lakebase')}>
          <rect x={232} y={336} width={488} height={220} rx={14} className={styles.memoryGroup} />
          <g role="button" tabIndex={0} aria-label={`Lakebase Postgres: ${lakebase.name}`} aria-pressed={selected === 'lakebase'} className={styles.groupButton} data-selected={selected === 'lakebase'} onClick={() => choose('lakebase')} onKeyDown={(event) => keys(event, 'lakebase')}>
            <rect x={248} y={348} width={456} height={53} rx={6} className={styles.groupHit} />
            <Database x={256} y={352} width={20} height={20} className={styles.groupIcon} aria-hidden="true" />
            <text x={285} y={368} className={styles.groupTitle}>Lakebase Postgres</text>
            <text x={256} y={391} className={styles.groupSub}>Managed agent stores · a separate database for each store</text>
            <ArrowUpRight x={680} y={355} width={14} height={14} className={styles.groupIcon} aria-hidden="true" />
          </g>
        </g> : null}
        {byId.has('catalogue') ? <g data-muted={muted('catalogue')} className={styles.catalogueGroup}>
          <rect x={776} y={472} width={308} height={156} rx={14} className={styles.catalogueBoundary} />
          <ShieldCheck x={800} y={486} width={16} height={16} className={styles.groupIcon} aria-hidden="true" />
          <text x={825} y={499} className={styles.ucLabel}>UNITY CATALOG</text>
        </g> : null}
        <text x={350} y={638} className={styles.laneLabel}>02 / BACKGROUND MEMORY</text>
        {EDGES.filter((edge) => has(edge.from) && has(edge.to)).map((edge) => <g key={edge.id} className={styles.edgeGroup} data-muted={flow !== 'all' && flow !== edge.lane}>
          <path d={edge.d} className={edge.lane === 'turn' ? styles.turnEdge : edge.lane === 'dream' ? styles.dreamEdge : styles.loadEdge} markerEnd={`url(#${id}-${edge.lane})`} markerStart={'both' in edge && edge.both ? `url(#${id}-${edge.lane})` : undefined} />
          <FlowDot path={edge.d} tone={edge.lane === 'turn' ? 'online' : edge.lane} delay={EDGES.indexOf(edge)*.7}/>
          {'label' in edge ? <text x={edge.x} y={edge.y} textAnchor={'start' in edge ? 'start' : 'end' in edge ? 'end' : 'middle'} className={styles.edgeLabel}>{edge.label}</text> : null}
        </g>)}
        <g data-muted={muted('shopper')} className={styles.shopper}>
          <rect x={20} y={146} width={148} height={108} rx={12} className={styles.shopperRect} />
          <UserRound x={38} y={164} width={22} height={22} className={styles.nodeIcon} aria-hidden="true" />
          <text x={38} y={211} className={styles.nodeTitle}>Shopper</text>
          <text x={38} y={235} className={styles.nodeSub}>Chat interface</text>
        </g>
        {Object.keys(NODES).map(renderNode)}
      </svg>
    </div></DiagramMotion>
    <div className={styles.legend}><span><i className={styles.liveKey} />Interactive requests + data</span><span><i className={styles.dreamKey} />Background memory</span><span><i className={styles.loadKey} />Catalogue load</span><span>Arrows show logical calls; responses return to the caller.</span></div>
    <div className={styles.support}>
      <div className={styles.supportHead}><GitBranch size={15} aria-hidden="true" /><h3>Deployment, identity &amp; quality</h3></div>
      <div className={styles.supportGrid}>{SUPPORT.filter((item) => byId.has(item.id)).map(({ id: key, title, sub, icon: SupportIcon }) => <button type="button" key={key} aria-pressed={selected === key} onClick={() => choose(key)} className={styles.supportCard}>
        <SupportIcon size={18} aria-hidden="true" /><strong>{title}</strong><span>{sub}</span><ArrowUpRight size={12} className={styles.supportArrow} aria-hidden="true" />
      </button>)}</div>
    </div>
    <div className={styles.detail} aria-live="polite">
      {selectedResource ? <>
        <div className={styles.detailHead}><div><p className={styles.kind}>{selectedResource.kind}</p><h3>{selectedResource.name}</h3></div><button type="button" className="btn btn-secondary btn-sm btn-icon" aria-label="Clear selection" onClick={() => setSelected(null)}><X size={16} aria-hidden="true" /></button></div>
        <p>{selectedResource.what}</p>
        {selectedResource.facts.length > 0 ? <ul>{selectedResource.facts.map((fact, index) => <li key={index}>{fact}</li>)}</ul> : null}
        {selectedResource.api ? <code>{selectedResource.api}</code> : null}
        {selectedResource.url ? <a className="btn btn-secondary btn-sm" href={selectedResource.url} target="_blank" rel="noopener noreferrer">{selectedResource.link_label}<ExternalLink size={14} aria-hidden="true" /></a> : null}
      </> : <p className={styles.hint}><Layers size={17} aria-hidden="true" />Select a service for its full resource name, configuration and workspace link.</p>}
    </div>
  </div>;
}
