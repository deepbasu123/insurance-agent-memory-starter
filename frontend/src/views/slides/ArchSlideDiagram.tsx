import { useId } from 'react';
import { DiagramMotion, FlowDot } from '../../components/diagrams/DiagramMotion';
import styles from './slides.module.css';

/** Simplified deployed topology. Product searches use a catalogue cache in the app. */
export function ArchSlideDiagram() {
  const id=useId();
  return <DiagramMotion><svg className={styles.architectureSvg} viewBox="0 0 1120 420" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
    <title id={`${id}-title`}>The deployed shopper application on Databricks</title>
    <desc id={`${id}-desc`}>A shopper chats with a custom agent in Databricks Apps. The agent uses Unity Gateway for model calls and managed Lakebase session and memory stores. SQL loads a governed product table into an app cache. A background serverless memory job reads new sessions, calls its dreamer model through Unity Gateway and updates memory.</desc>
    <defs><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className={styles.svgArrow}/></marker><marker id={`${id}-dream`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className={styles.svgDreamArrow}/></marker></defs>
    <rect x="234" y="170" width="480" height="136" rx="14" className={styles.svgGroup}/><text x="474" y="196" textAnchor="middle" className={styles.svgLabel}>LAKEBASE POSTGRES · SEPARATE STORE DATABASES</text>
    {['M174 64 H234','M714 58 H836','M474 110 V170'].map(path=><path key={path} d={path} className={styles.svgEdge} markerEnd={`url(#${id}-arrow)`}/>)}<text x="774" y="44" textAnchor="middle" className={styles.svgCaption}>Model calls</text><text x="488" y="148" className={styles.svgCaption}>Session + memory APIs</text>
    <path d="M690 110 V140 H964 V194" className={styles.svgLoadEdge} markerEnd={`url(#${id}-arrow)`}/><text x="840" y="164" className={styles.svgCaption}>Load catalogue</text>
    {['M306 282 V370 H362','M650 370 V282','M686 370 H1104 V90 H1096'].map(path=><path key={path} d={path} className={styles.svgDreamEdge} markerEnd={`url(#${id}-dream)`}/>)}<text x="728" y="356" className={styles.svgCaption}>Dreamer model via Unity Gateway</text>
    {['M174 64 H234','M714 58 H836','M474 110 V170'].map((path,i)=><FlowDot key={path} path={path} delay={i*.7}/>)}
    <FlowDot path="M690 110 V140 H964 V194" tone="load" delay={1.2}/>
    {['M306 282 V370 H362','M650 370 V282','M686 370 H1104 V90 H1096'].map((path,i)=><FlowDot key={path} path={path} tone="dream" delay={i*1.8}/>)}
    <rect x="10" y="28" width="164" height="72" rx="12" className={styles.svgNode}/><text x="30" y="59" className={styles.svgTitle}>Shopper</text><text x="30" y="84" className={styles.svgBody}>Chat + tools</text>
    <rect x="234" y="16" width="480" height="94" rx="12" className={styles.svgStrong}/><text x="258" y="52" className={styles.svgStrongTitle}>Databricks Apps</text><text x="258" y="82" className={styles.svgStrongBody}>React + FastAPI · agent tools + product cache</text>
    <rect x="836" y="16" width="260" height="94" rx="12" className={styles.svgNode}/><text x="856" y="52" className={styles.svgTitle}>Unity Gateway</text><text x="856" y="80" className={styles.svgBody}>Chat + dreamer model services</text>
    <rect x="258" y="216" width="204" height="66" rx="10" className={styles.svgNode}/><text x="278" y="244" className={styles.svgTitle}>Session store</text><text x="278" y="268" className={styles.svgBody}>Messages + tool items</text>
    <rect x="486" y="216" width="204" height="66" rx="10" className={styles.svgNode}/><text x="506" y="244" className={styles.svgTitle}>Memory store</text><text x="506" y="268" className={styles.svgBody}>Hybrid memory recall</text>
    <rect x="836" y="194" width="260" height="96" rx="12" className={styles.svgNode}/><text x="856" y="227" className={styles.svgTitle}>Governed products</text><text x="856" y="254" className={styles.svgBody}>Delta table → SQL warehouse</text><text x="856" y="278" className={styles.svgBody}>→ app catalogue cache</text>
    <rect x="362" y="338" width="324" height="66" rx="12" className={styles.svgDreamNode}/><text x="386" y="366" className={styles.svgTitle}>Memory pipeline</text><text x="386" y="390" className={styles.svgBody}>Manual trigger · serverless job</text>
  </svg></DiagramMotion>;
}
