import { useId } from 'react';
import styles from './ui.module.css';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Use "dark" on the navy demo bar. */
  tone?: 'light' | 'dark';
  disabled?: boolean;
}

/** A native checkbox styled as a switch, so keyboard and screen reader behaviour come for free. The state is also written as text. */
export function Switch({ checked, onChange, label, tone = 'light', disabled = false }: SwitchProps) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={[styles.switchLabel, tone === 'dark' ? styles.dark : '', disabled ? styles.disabled : ''].filter(Boolean).join(' ')}
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        className={styles.switchInput}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.track} aria-hidden="true" />
      <span className={styles.switchText}>{label}</span>
      <span className={styles.state} aria-hidden="true">
        {checked ? 'On' : 'Off'}
      </span>
    </label>
  );
}
