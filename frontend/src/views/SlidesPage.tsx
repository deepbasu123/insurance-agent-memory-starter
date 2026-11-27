import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Database, FileText, FolderOpen, Layers, Maximize2, Minimize2, Play, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import coverWhite from '../assets/insurance-memory-logo-white.svg';
import databricksWhite from '../assets/databricks-logo-white.svg';
import databricksMark from '../assets/databricks-mark.svg';
import { navigate } from '../app/router';
import { MemoryArchitectureDiagram } from './slides/MemoryArchitectureDiagram';
import { DEMO, PROBLEM, SLIDES, type SlideId } from './slides/slidesContent';
import styles from './slides/slides.module.css';

function AssistantLink({ className, children }: { className?: string; children: ReactNode }) {
  return <a className={className} href={`/${window.location.search}`} onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (document.fullscreenElement) void document.exitFullscreen();
    navigate('assistant');
  }}>{children}</a>;
}
function SlideBody({ id }: { id: SlideId }) {
  switch (id) {
    case 'cover': return <div className={styles.coverLayout}>
      <div className={styles.coverCopy}>
        <div className={styles.coverLogos}><img src={databricksWhite} alt="Databricks" /><span /><img src={coverWhite} alt="Insurance Memory" /></div>
        <p className={styles.eyebrow}>Persistent memory for production agents</p>
        <h1 className={styles.coverTitle}>MemCurrent</h1>
        <p className={styles.coverLead}>Useful context,<br />carried into the next session.</p>
        <p className={styles.coverDescription}>Remember preferences, reuse successful workflows, and refine what the agent knows.</p>
        <div className={styles.coverTags}><span>Databricks Research</span><span>Agent Memory · Beta</span></div>
      </div>
      <div className={styles.memoryVisual} aria-label="Illustrative derived memory file tree">
        <div className={styles.visualHeader}><span className={styles.visualIcon}><Layers size={23} /></span><div><span className={styles.micro}>DERIVED MEMORY</span><strong>Context that carries forward</strong></div><span className={styles.visualStatus} /></div>
        <div className={styles.fileIndex}><FileText size={20} /><span>memory.md</span><span>Index</span></div>
        <div className={styles.fileTree}>{[{icon:FolderOpen,title:'Preferences',body:'How this user likes to work'},{icon:ShieldCheck,title:'Corrections',body:'What to do differently next time'},{icon:Workflow,title:'Workflows',body:'Steps that worked before'}].map(({icon:Icon,title,body})=><div key={title}><Icon size={20}/><span><strong>{title}</strong><small>{body}</small></span><ArrowUpRight size={16}/></div>)}</div>
        <div className={styles.visualFooter}><Sparkles size={17}/><span>Refined through tools and background dreaming</span></div>
      </div>
      <p className={styles.coverCaption}>Research architecture behind Agent Memory and memory in Genie</p>
    </div>;
    case 'problem': return <div className={styles.problemLayout}>
      <p className={styles.lede}>A returning user should not have to teach an agent the same preferences, definitions and corrections again.</p>
      <div className={styles.comparison}>
        <article className={styles.comparisonPanel}><p className={styles.panelLabel}>Without memory</p><h3>Repeat the discovery</h3><ul>{PROBLEM.without.map(t=><li key={t}>{t}</li>)}</ul></article>
        <article className={`${styles.comparisonPanel} ${styles.comparisonOn}`}><p className={styles.panelLabel}>With MemCurrent</p><h3>Build on useful context</h3><ul>{PROBLEM.withMemory.map(t=><li key={t}>{t}</li>)}</ul></article>
      </div>
      <div className={styles.exampleStrip}><BookOpen size={21}/><p>From “Which tables define this metric?” to a reusable definition and a known workflow.</p></div>
    </div>;
    case 'architecture': return <div className={`${styles.diagramLayout} ${styles.memoryArchitecture}`}><MemoryArchitectureDiagram />
      <div className={styles.memoryExplainers}>
        <article><h3>Episodic · the full history</h3><p>What happened in a session: messages, tool calls and results, saved in order.</p></article>
        <article><h3>Derived · the useful takeaways</h3><p>Facts, preferences and workflows the agent can reuse in future sessions.</p></article>
      </div>
    </div>;
    case 'demo': return <div className={styles.demoLayout}>
      <div><ol className={styles.demoSteps}>{DEMO.map((step,i)=><li key={step.title}><span>{String(i+1).padStart(2,'0')}</span><div><h3>{step.title}</h3><p>{step.body}</p></div></li>)}</ol><AssistantLink className={styles.cta}>Open the live assistant<ArrowRight size={20}/></AssistantLink></div>
      <div className={styles.demoPreview}><div className={styles.demoPreviewHead}><span className="studio-orb"><Sparkles size={18}/></span><span><strong>Comparison assistant</strong><small>Memory on · model choice in the header</small></span></div><div className={styles.demoMessage}>Hi again. Can you help with home insurance?</div><div className={styles.demoTool}><Database size={16}/><span>Saved details available</span><span>New chat</span></div><p className={styles.demoAnswer}>The assistant can reuse saved details and ask for any home-cover information still missing.</p><div className={styles.demoInput}>Ask about your next comparison…<ArrowRight size={17}/></div><p className={styles.synthetic}>Illustrative UI · synthetic shoppers, products and prices</p></div>
    </div>;
  }
}
function indexFromHash() {
  const value=Number(window.location.hash.slice(1));
  return Number.isInteger(value)&&value>=1&&value<=SLIDES.length?value-1:0;
}
export function SlidesPage() {
  const [index,setIndex]=useState(indexFromHash);
  const [presenting,setPresenting]=useState(false);
  const [showNotes,setShowNotes]=useState(false);
  const [scale,setScale]=useState(1);
  const viewerRef=useRef<HTMLDivElement>(null);
  const areaRef=useRef<HTMLDivElement>(null);
  const presentingRef=useRef(false);
  const last=SLIDES.length-1;
  const slide=SLIDES[index];
  const go=useCallback((target:number)=>setIndex(Math.min(last,Math.max(0,target))),[last]);
  const leavePresentation=useCallback(()=>{presentingRef.current=false;setPresenting(false);if(document.fullscreenElement)void document.exitFullscreen().catch(()=>undefined);},[]);
  const toggleFullscreen=useCallback(()=>{
    if(presentingRef.current){leavePresentation();return;}
    presentingRef.current=true;setPresenting(true);
    viewerRef.current?.requestFullscreen?.().catch(()=>undefined);
  },[leavePresentation]);
  useEffect(()=>{
    const area=areaRef.current;if(!area)return;
    const resize=()=>setScale(Math.max(.1,Math.min(area.clientWidth/1280,area.clientHeight/720)));
    resize();const observer=new ResizeObserver(resize);observer.observe(area);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{window.history.replaceState(window.history.state,'',`${window.location.pathname}${window.location.search}#${index+1}`);},[index]);
  useEffect(()=>{
    const onHash=()=>setIndex(indexFromHash());
    const onFullscreen=()=>{if(!document.fullscreenElement){presentingRef.current=false;setPresenting(false);}};
    window.addEventListener('hashchange',onHash);document.addEventListener('fullscreenchange',onFullscreen);
    return()=>{window.removeEventListener('hashchange',onHash);document.removeEventListener('fullscreenchange',onFullscreen);};
  },[]);
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(event.metaKey||event.ctrlKey||event.altKey)return;
      const target=event.target as HTMLElement|null;
      if(['INPUT','TEXTAREA','SELECT'].includes(target?.tagName??'')||target?.isContentEditable)return;
      if(event.key===' '&&['BUTTON','A','SUMMARY'].includes(target?.tagName??''))return;
      switch(event.key){
        case 'ArrowRight':case 'PageDown':case ' ':event.preventDefault();setIndex(v=>Math.min(last,v+1));break;
        case 'ArrowLeft':case 'PageUp':event.preventDefault();setIndex(v=>Math.max(0,v-1));break;
        case 'Home':event.preventDefault();setIndex(0);break;
        case 'End':event.preventDefault();setIndex(last);break;
        case 'f':case 'F':event.preventDefault();toggleFullscreen();break;
        case 'Escape':leavePresentation();break;
        default:break;
      }
    };
    window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
  },[last,toggleFullscreen,leavePresentation]);
  useEffect(()=>{areaRef.current?.scrollTo({top:0});},[index]);
  return <div className={`${styles.page} ${presenting?styles.presenting:''}`}>
    <div ref={viewerRef} className={styles.viewer}>
      <header className={styles.toolbar}><div><p>Presentation</p><h1>MemCurrent <span>/ Agent memory</span></h1></div><div className={styles.toolbarActions}><button type="button" aria-label="Presenter notes" aria-pressed={showNotes} onClick={()=>setShowNotes(v=>!v)}><BookOpen size={16}/><span>Presenter notes</span></button><button type="button" className={styles.presentButton} onClick={toggleFullscreen}>{presenting?<Minimize2 size={16}/>:<Play size={15}/>}<span>{presenting?'Exit presentation':'Present'}</span></button></div></header>
      <div className={styles.workspace}>
        <nav className={styles.slideNav} aria-label="Presentation slides"><p className={styles.navEyebrow}>The story <span>{SLIDES.length} slides</span></p><ol>{SLIDES.map((item,position)=><li key={item.id}><button type="button" aria-current={position===index?'step':undefined} aria-label={`Slide ${position+1}: ${item.label}`} onClick={()=>go(position)}><span className={styles.navNumber}>{String(position+1).padStart(2,'0')}</span><span className={styles.navCopy}><small>{item.section}</small><strong>{item.label}</strong></span><span className={styles.navIndicator}/></button></li>)}</ol><div className={styles.navFooter}><img src={databricksMark} alt=""/><span>Databricks Research<br/><small>Architecture + live demo</small></span></div></nav>
        <div className={styles.mainStage}>
          <div ref={areaRef} className={styles.stageArea}>
            <div className={styles.stage} style={{width:1280*scale,height:720*scale}}>
              <section key={slide.id} className={`${styles.slide} ${slide.dark?styles.dark:styles.light}`} style={{transform:`scale(${scale})`}} aria-roledescription="slide" aria-label={`Slide ${index+1} of ${SLIDES.length}: ${slide.label}`}>
                <div className={styles.slideContent}>{slide.id!=='cover'?<header className={styles.slideHead}><p className={styles.eyebrow}>{slide.kicker}</p><h2>{slide.title}</h2></header>:null}<SlideBody id={slide.id}/></div>
                <footer className={styles.slideFooter}><span><img src={databricksMark} alt=""/>MemCurrent · Agent memory on Databricks</span><span>{slide.sources[0]?<a href={slide.sources[0].href} target="_blank" rel="noopener noreferrer">{slide.sources[0].label}<ArrowUpRight size={12}/></a>:null}<b>{String(index+1).padStart(2,'0')} / {String(SLIDES.length).padStart(2,'0')}</b></span></footer>
              </section>
            </div>
          </div>
          <nav className={styles.controls} aria-label="Slide controls"><div className={styles.slidePosition}><strong>{String(index+1).padStart(2,'0')}</strong><span>/ {String(SLIDES.length).padStart(2,'0')}</span><span className={styles.currentLabel}>{slide.label}</span></div><div className={styles.progress} role="progressbar" aria-label="Presentation progress" aria-valuemin={1} aria-valuemax={SLIDES.length} aria-valuenow={index+1}><span style={{transform:`scaleX(${(index+1)/SLIDES.length})`}}/></div><div className={styles.controlButtons}><button type="button" aria-label="Previous slide" disabled={index===0} onClick={()=>go(index-1)}><ChevronLeft size={19}/></button><button type="button" aria-label="Next slide" disabled={index===last} onClick={()=>go(index+1)}><ChevronRight size={19}/></button><button type="button" aria-label={presenting?'Exit presentation':'Full screen'} onClick={toggleFullscreen}>{presenting?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button></div></nav>
          {showNotes?<aside className={styles.notes} aria-label="Presenter notes"><div><BookOpen size={15}/><h2>Presenter notes</h2><span>{slide.label}</span></div><p>{slide.notes}</p><div className={styles.noteLinks}>{slide.sources.map(source=><a key={source.href} href={source.href} target="_blank" rel="noopener noreferrer">{source.label}<ArrowUpRight size={13}/></a>)}</div></aside>:null}
        </div>
      </div>
      <p className={styles.keyboardHint}>← → to navigate <span>·</span> F to present <span>·</span> Esc to exit <span className={styles.mobileHint}>Scroll to read each slide</span></p>
      <p className="sr-only" aria-live="polite">Slide {index+1} of {SLIDES.length}: {slide.label}</p>
    </div>
  </div>;
}
