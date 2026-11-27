import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import styles from './DiagramMotion.module.css';

/** Directional markers illustrate data flow; they do not represent live traffic. */
export function FlowDot({ path, tone = 'online', delay = 0 }: { path: string; tone?: 'online' | 'dream' | 'load'; delay?: number }) {
  return <circle r="3.5" className={styles.flowDot} data-tone={tone} aria-hidden="true"
    style={{ offsetPath: `path('${path}')`, animationDelay: `${-delay}s` } as CSSProperties} />;
}
export function DiagramMotion({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return <div className={styles.root} data-paused={paused || reduced}>
    <div className={styles.viewport} role="region" tabIndex={0} aria-label="Architecture flow diagram. Scroll horizontally to explore."
      onKeyDown={(event) => {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', ' '].includes(event.key) && event.currentTarget.scrollWidth > event.currentTarget.clientWidth) event.stopPropagation();
      }}>{children}</div>
    <div className={styles.controls}><span>Illustrative flow<span className={styles.desktopHint}> · arrows show direction</span><span className={styles.scrollHint}> · swipe to explore →</span></span><button type="button" disabled={reduced} aria-pressed={paused || reduced} onClick={() => setPaused(value => !value)}>
      {paused || reduced ? <Play size={13} aria-hidden="true"/> : <Pause size={13} aria-hidden="true"/>}
      {reduced ? 'Reduced motion' : paused ? 'Play flow' : 'Pause flow'}
    </button></div>
  </div>;
}
