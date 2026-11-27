import { useCallback, useState } from 'react';
import { api, errorMessage } from '../../api';
import { useApp } from '../../app/AppContext';
import type { MemoryEntry } from '../../types';

export interface MemoryActions {
  /** The entry awaiting confirmation. Null when no delete is pending. */
  pending: MemoryEntry | null;
  /** Opens the confirmation for one entry. */
  requestDelete: (entry: MemoryEntry) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  busy: boolean;
  error: string | null;
  /** The id of the entry being deleted right now, for disabling its button. */
  deletingId: string | null;
}

/** Delete one memory entry for a shopper, after confirmation. Calls refresh on success. */
export function useMemoryActions(persona: string, refresh: () => Promise<unknown>): MemoryActions {
  const { toast } = useApp();
  const [pending, setPending] = useState<MemoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestDelete = useCallback((entry: MemoryEntry) => {
    setError(null);
    setPending(entry);
  }, []);

  const cancelDelete = useCallback(() => setPending(null), []);

  const confirmDelete = useCallback(async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteMemory(persona, pending.id);
      toast(`Deleted ${pending.path}. The raw conversations are kept.`, 'success');
      setPending(null);
      await refresh();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [pending, persona, refresh, toast]);

  return {
    pending,
    requestDelete,
    cancelDelete,
    confirmDelete,
    busy,
    error,
    deletingId: busy && pending ? pending.id : null,
  };
}
