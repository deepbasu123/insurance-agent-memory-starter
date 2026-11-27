import { useEffect, useState } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AssistantCard } from '../chat/AssistantCard';
import { Sheet } from '../components/ui/Sheet';
import { Rail } from '../rail/Rail';
import styles from './AssistantPage.module.css';

export function AssistantPage() {
  const { bts } = useApp();
  const [draft, setDraft] = useState('');
  const [railVisible, setRailVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 1199px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width: 1199px)');
    const update = () => setNarrow(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const showRail = bts && railVisible && !narrow;
  return <div className={styles.page}>
    <div className={styles.heading}>
      <div><h1>Your comparison, in context.</h1><p>The conversation, tool calls and memory changes in one place.</p></div>
      {bts ? <button type="button" className={`btn btn-secondary btn-sm ${styles.contextButton}`} aria-expanded={narrow ? drawerOpen : railVisible} aria-controls={narrow ? undefined : 'conversation-context'} onClick={() => narrow ? setDrawerOpen(true) : setRailVisible((value) => !value)}>
        {showRail ? <PanelRightClose size={16} aria-hidden="true" /> : <PanelRightOpen size={16} aria-hidden="true" />}{showRail ? 'Hide context' : 'Show context'}
      </button> : null}
    </div>
    <div className={`${styles.layout} ${showRail ? styles.withRail : ''}`}>
      <AssistantCard draft={draft} onDraftChange={setDraft} />
      {showRail ? <div id="conversation-context" className={styles.context}><h2>Conversation context</h2><Rail /></div> : null}
    </div>
    <Sheet open={bts && narrow && drawerOpen} onClose={() => setDrawerOpen(false)} title="Conversation context"><Rail /></Sheet>
  </div>;
}
