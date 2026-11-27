import { GitBranch, MessageCircle, Presentation, RotateCcw, ShieldCheck } from 'lucide-react';
import ukLogo from '../assets/insurance-memory-logo.svg';
import auLogo from '../assets/insurance-memory-logo.svg';
import databricks from '../assets/databricks-logo.svg';
import databricksWhite from '../assets/databricks-logo-white.svg';
import { useApp } from './AppContext';
import { useTheme } from './ThemeContext';
import { navigate, routePath, useRoute, type Route } from './router';
import styles from './Sidebar.module.css';
const PAGES = [
  { route: 'assistant' as Route, label: 'Comparison assistant', icon: MessageCircle },
  { route: 'how' as Route, label: 'How it works', icon: GitBranch },
  { route: 'slides' as Route, label: 'Presentation', icon: Presentation },
];
export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const route = useRoute();
  const { site, personas, persona, setPersona, requestReset } = useApp();
  const { theme } = useTheme();
  return <div className={styles.inner}>
    <a className={styles.brand} href={`${routePath('assistant')}${location.search}`} aria-label="Insurance Memory assistant" onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault(); navigate('assistant'); onNavigate?.();
    }}><img src={site === 'au' ? auLogo : ukLogo} alt="Insurance Memory" /></a>
    <p className={styles.kicker}>Agent Memory</p>
    <nav className={styles.nav} aria-label="Pages">
      {PAGES.map(({ route: page, label, icon: Icon }) => <a key={page} className={`${styles.navLink} ${route === page ? styles.selected : ''}`} href={`${routePath(page)}${location.search}`} aria-current={route === page ? 'page' : undefined} onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault(); navigate(page); onNavigate?.();
      }}><Icon size={17} aria-hidden="true" /><span>{label}</span></a>)}
    </nav>
    <p className={styles.kicker}>Demo shoppers</p>
    <div className={styles.shoppers} role="group" aria-label="Demo shoppers">
      {personas.map((shopper) => <button type="button" key={shopper.id} className={`${styles.shopper} ${shopper.id === persona ? styles.current : ''}`} aria-pressed={shopper.id === persona} onClick={() => { setPersona(shopper.id); onNavigate?.(); }}>
        <span className={styles.avatar} aria-hidden="true">{shopper.initials}</span>
        <span className={styles.shopperCopy}><strong>{shopper.name}</strong><small>{shopper.location.split(' QLD')[0]}</small></span>
        {shopper.id === persona ? <span className={styles.activeDot} /> : null}
      </button>)}
    </div>
    <div className={styles.bottom}>
      <button type="button" className={styles.reset} onClick={() => requestReset(persona)}><RotateCcw size={16} aria-hidden="true" />Reset demo</button>
      <div className={styles.attribution}><img src={theme === 'dark' ? databricksWhite : databricks} alt="Databricks" /><p>Agent Memory demo<br />Synthetic shoppers and products.</p></div>
      <p className={styles.footnote}><ShieldCheck size={14} aria-hidden="true" />Not a quote service</p>
    </div>
  </div>;
}
export function Sidebar() {
  return <aside className={styles.sidebar} aria-label="App navigation"><Navigation /></aside>;
}
