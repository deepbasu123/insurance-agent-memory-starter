import dbxFull from '../assets/databricks-logo.svg';
import dbxWhite from '../assets/databricks-logo-white.svg';
import type { SiteSkin } from '../types';
import styles from './site.module.css';

/** The demo disclaimer, and the one Databricks mark the brief allows below the demo bar. */
export function SiteFooter({ site }: { site: SiteSkin }) {
  return (
    <footer className={site === 'uk' ? styles.ukFooter : styles.auFooter}>
      <div className={styles.container}>
        <p className={styles.footerLine}>Demo with synthetic shoppers, providers and prices. Not a quote service.</p>
        <p className={styles.poweredBy}>
          Powered by <img src={site === 'uk' ? dbxFull : dbxWhite} alt="Databricks" height={24} />
        </p>
      </div>
    </footer>
  );
}
