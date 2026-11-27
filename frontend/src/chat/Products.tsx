import { useState } from 'react';
import { Check, Star } from 'lucide-react';
import { FEATURE_LABELS, VERTICAL_FEATURES } from '../lib/features';
import { formatMoney } from '../lib/format';
import type { Product, ProductsEvent } from '../types';
import styles from './products.module.css';

const TOP = 3;

/** Up to three features the product includes, from the vertical's feature list. */
function ticks(product: Product, vertical: string): string[] {
  const keys = VERTICAL_FEATURES[vertical] ?? Object.keys(FEATURE_LABELS);
  return keys
    .filter((key) => product[key] === true)
    .map((key) => FEATURE_LABELS[key] ?? key)
    .slice(0, 3);
}

function ProductCard({ product, vertical }: { product: Product; vertical: string }) {
  const included = ticks(product, vertical);
  return (
    <article className={styles.card} aria-label={`${product.product_name} from ${product.provider}`}>
      <div className={styles.productHead}>
        <span className={styles.monogram} aria-hidden="true">{product.provider.charAt(0).toLowerCase()}</span>
        <div className={styles.productIdentity}><p className={styles.provider}>{product.provider}</p><h4 className={styles.name}>{product.product_name}</h4></div>
        <div className={styles.priceRow}><p className={styles.price}>{formatMoney(product.monthly_premium)}</p><p className={styles.per}>AUD / month</p></div>
      </div>
      <p className={styles.cover}>{product.cover_type} · {formatMoney(product.excess)} excess</p>
      {included.length > 0 ? <ul className={styles.ticks}>{included.map((label) => <li key={label}><Check size={12} aria-hidden="true" />{label}</li>)}</ul> : null}
      <details className={styles.policyDetails}><summary>Policy details</summary><p>{product.summary}</p><p className={styles.rating}>{typeof product.rating === 'number' ? <><Star size={12} aria-hidden="true" />{product.rating.toFixed(1)} out of 5</> : 'No rating yet'}</p></details>
    </article>
  );
}

/** The products a turn's search returned: the top three, with a control to show the rest. */
export function Products({ data }: { data: ProductsEvent }) {
  const [all, setAll] = useState(false);
  const shown = all ? data.products : data.products.slice(0, TOP);
  const total = data.match_count || data.products.length;
  const count = data.products.length;

  if (count === 0) {
    return (
      <section className={styles.wrap} aria-label="Matching policies">
        <p className={styles.none}>No policies match these filters.</p>
      </section>
    );
  }

  return (
    <section className={styles.wrap} aria-label="Matching policies">
      <p className={styles.caption}>
        {total.toLocaleString('en-AU')} matching {total === 1 ? 'policy' : 'policies'}
        {total > count ? `, showing the ${count} cheapest` : ''}
      </p>
      <ul className={styles.grid}>
        {shown.map((product) => (
          <li key={product.product_id}>
            <ProductCard product={product} vertical={data.vertical} />
          </li>
        ))}
      </ul>
      <div className={styles.footer}>
        {count > TOP ? (
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={all} onClick={() => setAll((value) => !value)}>
            {all ? `Show top ${TOP}` : `Show all ${count}`}
          </button>
        ) : null}
        {data.over_budget_count > 0 ? <span className={styles.note}>{data.over_budget_count} over budget, not shown</span> : null}
        {data.source && data.source !== 'unity_catalog' ? <span className={styles.note}>Source: {data.source}</span> : null}
      </div>
    </section>
  );
}
