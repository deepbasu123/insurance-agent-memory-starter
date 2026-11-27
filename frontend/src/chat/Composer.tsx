import type { FormEvent, KeyboardEvent } from 'react';
import { ArrowUp, Layers, Sparkles } from 'lucide-react';
import { useChat } from './ChatContext';
import styles from './assistant.module.css';
export const MESSAGE_ID = 'assistant-message';
export interface ComposerProps { value: string; onChange: (value: string) => void; onSend: (text: string) => void; disabled: boolean; }
export function Composer({ value, onChange, onSend, disabled }: ComposerProps) {
  const { memory } = useChat();
  const canSend = !disabled && value.trim().length > 0;
  const submit = (event?: FormEvent) => { event?.preventDefault(); if (canSend) onSend(value.trim()); };
  return <form className={styles.composer} onSubmit={submit}>
    <div className={styles.inputWell}>
      <label htmlFor={MESSAGE_ID} className="sr-only">Message to your assistant</label>
      <textarea id={MESSAGE_ID} className={styles.field} rows={2} value={value} disabled={disabled} placeholder="Ask about your next comparison…" onChange={(event) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
      }} />
      <div className={styles.inputControls}>
        <Sparkles size={15} aria-hidden="true" />
        <span className={styles.composerReady}>{disabled ? 'Working on your reply' : 'Ready for your next comparison'}</span>
        <span className={styles.inputMemory}><Layers size={12} aria-hidden="true" />Memory {memory ? 'on' : 'off'}</span>
        <button type="submit" className={styles.send} disabled={!canSend} aria-label="Send message"><ArrowUp size={19} aria-hidden="true" /></button>
      </div>
    </div>
    <p className={styles.composerCaption}><span>Synthetic shoppers, providers and prices. Not a quote service.</span><span>Enter to send · Shift + Enter for a new line</span></p>
  </form>;
}
