import { useId } from 'react';
import { DiagramMotion, FlowDot } from '../../components/diagrams/DiagramMotion';
import styles from './slides.module.css';

/** Conceptual research architecture; the deployed app has its own slide. */
export function MemoryArchitectureDiagram() {
  const id = useId();
  return <DiagramMotion><svg className={styles.architectureSvg} viewBox="0 0 1120 400" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
    <title id={`${id}-title`}>MemCurrent: two memory stores and three access patterns</title>
    <desc id={`${id}-desc`}>A production agent uses automatic plugins and on-demand memory tools. A plugin appends raw messages, tool calls and results to episodic memory and loads an index of derived memory. Tools search and fetch across both stores; add, update and delete change derived memory. Both stores use managed Lakebase storage. An offline dreaming pipeline reads sessions and distils, merges and maintains derived memory.</desc>
    <defs><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className={styles.svgArrow} /></marker><marker id={`${id}-dream`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className={styles.svgDreamArrow} /></marker></defs>
    <rect x="40" y="180" width="1040" height="124" rx="14" className={styles.svgGroup} />
    <text x="560" y="203" textAnchor="middle" className={styles.svgLabel}>LAKEBASE POSTGRES · MANAGED MEMORY STORAGE</text>
    {['M286 48 V78','M838 48 V78','M202 142 V224','M754 224 V164 H468 V142','M856 142 V224'].map(path=><path key={path} d={path} className={styles.svgEdge} markerEnd={`url(#${id}-arrow)`}/>)}
    <path d="M1018 142 V212 H480 V224" className={styles.svgEdge} markerEnd={`url(#${id}-arrow)`}/>
    {['M286 48 V78','M838 48 V78','M202 142 V224','M754 224 V164 H468 V142','M856 142 V224','M1018 142 V212 H480 V224'].map((path,i)=><FlowDot key={path} path={path} delay={i*.6}/>)}
    <text x="216" y="170" className={styles.svgCaption}>Append session</text><text x="584" y="159" className={styles.svgCaption}>Load index</text><text x="870" y="170" className={styles.svgCaption}>Edit derived</text>
    {['M240 290 V360 H390','M730 360 H858 V290'].map(path=><path key={path} d={path} className={styles.svgDreamEdge} markerEnd={`url(#${id}-dream)`}/>)}
    {['M240 290 V360 H390','M730 360 H858 V290'].map((path,i)=><FlowDot key={path} path={path} tone="dream" delay={i*2}/>)}
    <text x="253" y="330" className={styles.svgCaption}>Read new sessions</text><text x="868" y="330" className={styles.svgCaption}>Update memory</text>
    <rect x="64" y="0" width="992" height="48" rx="12" className={styles.svgStrong} /><text x="560" y="31" textAnchor="middle" className={styles.svgStrongTitle}>Production agent · custom agent or Genie</text>
    <rect x="64" y="78" width="444" height="64" rx="12" className={styles.svgNode} /><text x="84" y="105" className={styles.svgTitle}>01 / Plugins</text><text x="84" y="130" className={styles.svgBody}>Automatic session logging + memory index</text>
    <rect x="620" y="78" width="436" height="64" rx="12" className={styles.svgNode} /><text x="640" y="105" className={styles.svgTitle}>02 / Memory tools</text><text x="640" y="130" className={styles.svgBody}>Search · fetch · add · update · delete</text>
    <rect x="64" y="224" width="444" height="66" rx="10" className={styles.svgNode} /><text x="84" y="251" className={styles.svgTitle}>Episodic memory</text><text x="84" y="276" className={styles.svgBody}>Messages + tool activity, saved in order</text>
    <rect x="620" y="224" width="436" height="66" rx="10" className={styles.svgNode} /><text x="640" y="251" className={styles.svgTitle}>Derived memory</text><text x="640" y="276" className={styles.svgBody}>Facts, preferences + workflows to reuse</text>
    <rect x="390" y="328" width="340" height="64" rx="12" className={styles.svgDreamNode} /><text x="560" y="355" textAnchor="middle" className={styles.svgTitle}>03 / Offline dreaming</text><text x="560" y="380" textAnchor="middle" className={styles.svgBody}>Distil → Merge → Maintain</text>
  </svg></DiagramMotion>;
}
