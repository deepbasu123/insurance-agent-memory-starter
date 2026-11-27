import { useState } from 'react';
import { ChevronRight, Menu, Moon, Sun } from 'lucide-react';
import { useChat } from '../chat/ChatContext';
import { Sheet } from '../components/ui/Sheet';
import { Switch } from '../components/ui/Switch';
import { useApp } from './AppContext';
import { Navigation } from './Sidebar';
import { useTheme } from './ThemeContext';
import { useRoute } from './router';
import styles from './DemoBar.module.css';

export function DemoBar() {
  const route = useRoute();
  const { personas, persona, setPersona, bts, setBts } = useApp();
  const { memory, setMemory } = useChat();
  const { theme, setTheme } = useTheme();
  const [navOpen, setNavOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const controls = <>
    <Switch checked={memory} onChange={(value) => setMemory(value, persona)} label="Memory" />
    <Switch checked={bts} onChange={setBts} label="Behind the scenes" />
    <label className={styles.shopper}><span className="sr-only">Shopper</span><select name="shopper" value={persona} onChange={(event) => setPersona(event.target.value)}>{personas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
  </>;
  return <>
    <header className={styles.bar}>
      <button type="button" className={`btn btn-icon ${styles.mobileNav}`} aria-label="Open navigation" onClick={() => setNavOpen(true)}><Menu size={20} aria-hidden="true" /></button>
      <div className={styles.breadcrumb}><span>Agent Memory</span><ChevronRight size={13} aria-hidden="true" /><strong>{route === 'assistant' ? 'Conversation' : route === 'how' ? 'How it works' : 'Presentation'}</strong></div>
      <div className={styles.controls}>{route !== 'slides' ? controls : null}</div>
      {route !== 'slides' ? <button type="button" className={`btn btn-secondary btn-sm ${styles.mobileControls}`} onClick={() => setControlsOpen(true)}>Controls</button> : null}
      <div className={styles.theme} role="group" aria-label="Colour theme">
        <button type="button" aria-label="Light theme" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={15} aria-hidden="true" /></button>
        <button type="button" aria-label="Dark theme" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={15} aria-hidden="true" /></button>
      </div>
    </header>
    <Sheet open={navOpen} onClose={() => setNavOpen(false)} title="Navigation"><Navigation onNavigate={() => setNavOpen(false)} /></Sheet>
    <Sheet open={controlsOpen} onClose={() => setControlsOpen(false)} title="Demo controls"><div className={styles.mobileMenu}>{controls}</div></Sheet>
  </>;
}
