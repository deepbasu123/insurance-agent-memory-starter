import { ArrowRight, Car, Coffee, House } from 'lucide-react';
import type { GuideStep } from '../types';
import styles from './assistant.module.css';

const BEATS = [
  { icon: Car, title: 'First visit', body: 'Car cover and a few details.' },
  { icon: Coffee, title: 'After coffee', body: 'A new chat about car cover.' },
  { icon: House, title: 'Home cover, later', body: 'Another chat. Saved details available.' },
];

export function StoryIntro({ name, steps, onStart }: { name: string; steps: GuideStep[]; onStart: () => void }) {
  return <div className={styles.storyIntro}>
    <span className={styles.storyEmblem} aria-hidden="true"><Coffee size={25}/></span>
    <p className={styles.emptyEyebrow}>{name}’s comparison story</p>
    <h3>From car cover<br/>to home insurance.</h3>
    <p className={styles.storyLead}>{name} shares her details, returns after coffee, then comes back for home cover. Three chats with saved memory available.</p>
    <ol className={styles.storyBeats}>{BEATS.map(({ icon: Icon, title, body }, i) => <li key={title}>
      <span className={styles.beatIcon}><Icon size={17} aria-hidden="true"/></span><div><span>0{i + 1}</span><strong>{title}</strong><p>{body}</p></div>
    </li>)}</ol>
    <button type="button" className={styles.storyStart} onClick={onStart}>{steps[0]?.button_label ?? `Begin ${name}’s chat`}<ArrowRight size={16} aria-hidden="true"/></button>
    <p className={styles.storyFootnote}>A guided demo with a synthetic shopper. Replies come from the selected model.</p>
  </div>;
}
