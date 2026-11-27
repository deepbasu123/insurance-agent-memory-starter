import { useEffect, useState } from 'react';
import { Database, ExternalLink, RotateCcw } from 'lucide-react';
import { api, errorMessage } from '../api';
import { useApp } from '../app/AppContext';
import { useChat } from '../chat/ChatContext';
import { EntryDeleteDialog } from './EntryDeleteDialog';
import { Sheet } from '../components/ui/Sheet';
import { Spinner } from '../components/ui/Spinner';
import { formatDateTime, provenance, topFolder } from '../lib/format';
import { Markdown } from '../lib/Markdown';
import type { MemoryEntry, ShopperState } from '../types';
import { useMemoryActions } from '../components/memory/useMemoryActions';
import styles from './rail.module.css';

const ENTRY_TITLES: Record<string, string> = {
  '/car-insurance/preferences.md': 'Cover preferences', '/profile/vehicle.md': 'Vehicle',
  '/profile/location.md': 'Location', '/contact-preferences.md': 'Contact preference',
};
function entryTitle(path: string): string {
  return ENTRY_TITLES[path] ?? path.replace(/^\//, '').replace(/\.md$/, '').replaceAll('/', ' / ').replaceAll('-', ' ');
}
function entrySummary(entry: MemoryEntry): string {
  const lines = entry.content.split('\n').map((line) => line.replace(/^#+\s*|^[-*]\s*/g, '').trim()).filter(Boolean);
  return (lines.find((line) => /^budget:/i.test(line)) ?? lines[0] ?? entry.description).slice(0, 150);
}

/** Seed statuses that mean Liam's history is still being built. */
const SEEDING = new Set(['seeding', 'waiting', 'dreaming']);
const POLL_MS = 5000;
const WATCH_MS = 300000;
const FRESH_MS = 1400;

export interface MemorySectionProps {
  persona: string;
  firstName: string;
  state: ShopperState | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<ShopperState | null>;
  memoryOn: boolean;
}

/** What memory holds for the shopper, grouped by folder. Click an entry to read it, or to delete it. */
export function MemorySection({ persona, firstName, state, loading, error, refresh, memoryOn }: MemorySectionProps) {
  const { links, openSql, toast, personaInfo } = useApp();
  const info = personaInfo(persona);
  const chat = useChat();
  const actions = useMemoryActions(persona, refresh);
  const [selected, setSelected] = useState<MemoryEntry | null>(null);
  const [starting, setStarting] = useState(false);
  const [watching, setWatching] = useState(false);
  const entries = state?.entries ?? [];
  const seed = persona === 'liam' ? (state?.seed ?? null) : null;
  const seedActive = seed !== null && SEEDING.has(seed.status);
  const showRestore = persona === 'liam' && state !== null && entries.length === 0 && !seedActive;
  const marks = chat.marks[persona] ?? {};
  const memoryLink = links.memory_store ?? null;

  useEffect(() => {
    if (!watching && !seedActive) return undefined;
    const id = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(id);
  }, [watching, seedActive, refresh]);

  useEffect(() => {
    if (!watching) return undefined;
    const id = window.setTimeout(() => setWatching(false), WATCH_MS);
    return () => window.clearTimeout(id);
  }, [watching]);

  const restore = async () => {
    setStarting(true);
    try {
      await api.restoreHistory();
      toast("Restoring Liam's history. It takes a few minutes.", 'info');
      setWatching(true);
      void refresh();
    } catch (err: unknown) {
      toast(errorMessage(err), 'error');
    } finally {
      setStarting(false);
    }
  };

  const groups = new Map<string, MemoryEntry[]>();
  for (const entry of entries) {
    const folder = topFolder(entry.path);
    groups.set(folder, [...(groups.get(folder) ?? []), entry]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  const now = Date.now();

  return (
    <section className={styles.section} aria-labelledby="memory-title">
      <header className={styles.sectionHead}>
        <h3 id="memory-title" className={styles.sectionTitle}>
          What memory holds
        </h3>
        <div className={styles.headActions}>
          {memoryLink ? (
            <a
              className={styles.iconLink}
              href={memoryLink.url}
              target="_blank"
              rel="noopener noreferrer"
              title={memoryLink.label}
              aria-label={`${memoryLink.label}, opens in a new tab`}
            >
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          ) : null}
          <button type="button" className="btn btn-secondary btn-sm btn-icon" aria-label="See memory rows" title="See memory rows" onClick={() => openSql('memory_entries')}>
            <Database size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className={styles.profile}><span className={styles.profileAvatar}>{info?.initials ?? firstName.slice(0, 1)}</span><div><strong>{info?.name ?? firstName}</strong><p>{info?.location ?? ''}</p></div><span className={styles.entryCount}>{entries.length} entries</span></div>
      {!memoryOn ? <p className={styles.memoryOff}>Memory is off. Nothing is read from or saved to this list in the chat.</p> : null}
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {loading && state === null ? <p className={styles.lead}>Loading memory</p> : null}

      {state !== null && entries.length === 0 ? <p className={styles.lead}>Nothing remembered yet.</p> : null}

      {ordered.map(([folder, items]) => (
        <div key={folder} className={styles.group}>
          {entries.length > 6 ? <p className={styles.folder}>{folder}</p> : null}
          {items.map((entry) => {
            const mark = marks[entry.path];
            const fresh = mark !== undefined && mark.op !== 'deleted' && now - mark.at < FRESH_MS;
            const origin = provenance(entry.source_type);
            return (
              <button
                key={`${entry.id}-${fresh ? mark?.at : 0}`}
                type="button"
                className={`${styles.entry} ${fresh ? styles.fresh : ''}`}
                onClick={() => setSelected(entry)}
              >
                <span className={styles.entryPath}>{entryTitle(entry.path)}{mark?.op === 'updated' ? <span className={styles.updated}>Updated</span> : null}</span>
                <span className={styles.entryValue}>{entrySummary(entry)}</span>
                <span className={styles.entryDesc}>{entry.path}</span>
                <span className={styles.tags}>
                  <span className={`${styles.tag} ${origin.kind === 'pipeline' ? styles.tagPipeline : ''}`}>{origin.label}</span>
                  {state?.pipeline_touched?.[entry.path] === 'updated' ? <span className={styles.tag}>Updated by the pipeline</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      ))}

      {showRestore ? (
        <div className={styles.restore}>
          <p>Liam&apos;s seeded history is not in the stores right now. Restoring writes it back and runs the pipeline. It takes about 4 minutes.</p>
          <button type="button" className="btn btn-primary btn-sm" disabled={starting || watching} onClick={() => void restore()}>
            {starting || watching ? <Spinner /> : <RotateCcw size={14} aria-hidden="true" />}
            {starting || watching ? 'Restoring' : "Restore Liam's history"}
          </button>
        </div>
      ) : null}
      {seedActive && seed ? <p className={styles.lead}>{seed.detail}</p> : null}

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.path ?? 'Memory entry'}
        subtitle={selected?.description || undefined}
        side="right"
        theme="dbx-light"
        footer={
          selected ? (
            <>
              {memoryLink ? (
                <a className="btn btn-secondary btn-sm" href={memoryLink.url} target="_blank" rel="noopener noreferrer" aria-label="Open the memory database in Lakebase, opens in a new tab">
                  Open the memory database in Lakebase
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              ) : null}
              <button type="button" className="btn btn-danger btn-sm" onClick={() => actions.requestDelete(selected)}>
                Delete entry
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className={styles.entryBody}>
            <div className={styles.entryMeta}>
              <span className={styles.tag}>{provenance(selected.source_type).label}</span>
              {state?.pipeline_touched?.[selected.path] === 'updated' ? <span className={styles.tag}>Updated by the pipeline</span> : null}
              <span>Updated {formatDateTime(selected.update_time)}</span>
            </div>
            <div className={styles.entryText}>
              <Markdown text={selected.content} />
            </div>
          </div>
        ) : null}
      </Sheet>

      <EntryDeleteDialog actions={actions} name={firstName} />
    </section>
  );
}
