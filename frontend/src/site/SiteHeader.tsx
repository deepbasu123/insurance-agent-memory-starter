import { useState, type ReactNode } from 'react';
import { ChevronDown, CircleHelp, Smartphone, Star, User } from 'lucide-react';
import auLogo from '../assets/insurance-memory-logo-white.svg';
import auLogoMark from '../assets/insurance-memory-logo.svg';
import auLogoStacked from '../assets/insurance-memory-logo-white.svg';
import ukLogo from '../assets/insurance-memory-logo.svg';
import type { SiteSkin } from '../types';
import styles from './site.module.css';

const UK_NAV = ['Car', 'Home', 'Travel', 'Money', 'All insurance', 'Utilities', 'Business'];

/** A site link that goes nowhere. It is announced as dimmed, and does not respond. */
function Inert({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} aria-disabled="true" onClick={(event) => event.preventDefault()}>
      {children}
    </button>
  );
}

export interface SiteHeaderProps {
  site: SiteSkin;
  /** The signed-in shopper's first name, shown where the site shows the sign-in link. */
  firstName: string;
}

/** The customer's header for the chosen skin. Every link is inert, as the brief asks. */
export function SiteHeader({ site, firstName }: SiteHeaderProps) {
  return site === 'uk' ? <UkHeader firstName={firstName} /> : <AuHeader firstName={firstName} />;
}

function UkHeader({ firstName }: { firstName: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className={styles.ukHeader}>
      <div className={styles.ukUtility}>
        <Inert className={styles.utilityLink}>
          <Smartphone size={22} aria-hidden="true" />
          App
        </Inert>
        <Inert className={styles.utilityLink}>
          <Star size={22} aria-hidden="true" />
          Rewards
        </Inert>
        <Inert className={styles.utilityLink}>
          <CircleHelp size={22} aria-hidden="true" />
          Help
        </Inert>
        <Inert className={styles.utilityLink}>
          <User size={22} aria-hidden="true" />
          {firstName}
        </Inert>
      </div>
      <div className={styles.ukRow}>
        <img src={ukLogo} alt="Insurance Memory" className={styles.ukLogo} />
        <button
          type="button"
          className={styles.ukMenuButton}
          aria-expanded={menuOpen}
          aria-controls="uk-menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          Menu
        </button>
        <nav id="uk-menu" aria-label="Site sections" className={`${styles.ukNav} ${menuOpen ? styles.ukNavOpen : ''}`}>
          {UK_NAV.map((label) => (
            <Inert key={label} className={styles.ukNavLink}>
              {label}
            </Inert>
          ))}
          <Inert className={styles.ukInside}>Inside Insurance Memory</Inert>
        </nav>
      </div>
    </header>
  );
}

function AuHeader({ firstName }: { firstName: string }) {
  return (
    <header className={styles.auHeader}>
      <div className={styles.auRow}>
        <Inert className={styles.auMenu}>
          Menu
          <ChevronDown size={18} aria-hidden="true" />
        </Inert>
        <img src={auLogo} alt="Insurance Memory" className={styles.auLogoFull} />
        <img src={auLogoStacked} alt="Insurance Memory" className={styles.auLogoStacked} />
        <img src={auLogoMark} alt="Insurance Memory" className={styles.auLogoMark} />
        <Inert className={styles.auAccount}>
          <User size={18} aria-hidden="true" />
          <span className={styles.auName}>{firstName}</span>
        </Inert>
      </div>
    </header>
  );
}
