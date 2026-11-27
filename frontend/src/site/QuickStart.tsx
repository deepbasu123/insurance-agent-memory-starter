import { CarFront, HeartPulse, House, KeyRound, PawPrint, Plane, Zap, type LucideIcon } from 'lucide-react';
import { MESSAGE_ID } from '../chat/Composer';
import type { SiteSkin } from '../types';
import styles from './site.module.css';

interface Tile {
  label: string;
  icon: LucideIcon;
  /** The starter question a live tile puts in the message box. Null for the tiles that are visual only. */
  starter: string | null;
}

const TILES: Record<SiteSkin, Tile[]> = {
  uk: [
    {
      label: 'CAR',
      icon: CarFront,
      starter: 'I need car insurance with roadside assistance. What do you have?',
    },
    {
      label: 'HOME',
      icon: House,
      starter: 'I need home and contents insurance. What do you suggest?',
    },
    { label: 'PETS', icon: PawPrint, starter: null },
    { label: 'TRAVEL', icon: Plane, starter: null },
  ],
  au: [
    {
      label: 'Car Insurance',
      icon: CarFront,
      starter: 'I need car insurance with roadside assistance. What do you have?',
    },
    {
      label: 'Home Insurance',
      icon: House,
      starter: 'I need home and contents insurance. What do you suggest?',
    },
    { label: 'Health Insurance', icon: HeartPulse, starter: null },
    { label: 'Home Loans', icon: KeyRound, starter: null },
    { label: 'Electricity & Gas', icon: Zap, starter: null },
    { label: 'Travel Insurance', icon: Plane, starter: null },
  ],
};

export interface QuickStartProps {
  site: SiteSkin;
  onStarter: (text: string) => void;
}

/** Product tiles under the chat. Car and home fill the message box with a starter question. The rest are visibly inactive. */
export function QuickStart({ site, onStarter }: QuickStartProps) {
  return (
    <section className={styles.quickStart} aria-label="Products">
      <ul className={`${styles.tiles} ${site === 'uk' ? styles.tilesUk : styles.tilesAu}`}>
        {TILES[site].map((tile) => {
          const Icon = tile.icon;
          if (tile.starter === null) {
            return (
              <li key={tile.label}>
                <span className={styles.tileOff} aria-disabled="true" title="Not part of this demo">
                  <Icon size={site === 'uk' ? 22 : 20} aria-hidden="true" />
                  <span>{tile.label}</span>
                </span>
              </li>
            );
          }
          const starter = tile.starter;
          return (
            <li key={tile.label}>
              <button
                type="button"
                className={styles.tile}
                onClick={() => {
                  onStarter(starter);
                  document.getElementById(MESSAGE_ID)?.focus();
                }}
              >
                <Icon size={site === 'uk' ? 22 : 20} aria-hidden="true" />
                <span>{tile.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
