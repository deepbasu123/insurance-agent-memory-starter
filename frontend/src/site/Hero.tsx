import type { SiteSkin } from '../types';
import styles from './site.module.css';

/** The short hero above the assistant. One line of copy, so the chat starts above the fold. */
export function Hero({ site }: { site: SiteSkin }) {
  if (site === 'uk') {
    return (
      <section className={styles.ukHero} aria-labelledby="hero-title">
        <div className={styles.container}>
          <h1 id="hero-title" className={styles.ukTitle}>
            PICK UP WHERE YOU LEFT OFF
          </h1>
          <p className={styles.ukLead}>Tell the assistant what you need once. It keeps the details for your next comparison.</p>
        </div>
      </section>
    );
  }
  return (
    <section className={styles.auHero} aria-labelledby="hero-title">
      <div className={styles.container}>
        <h1 id="hero-title" className={styles.auTitle}>
          Compare <strong>Car Insurance</strong> with an assistant that remembers you
        </h1>
        <p className={styles.auLead}>Tell the assistant what you need once. It keeps the details for your next comparison.</p>
      </div>
    </section>
  );
}
