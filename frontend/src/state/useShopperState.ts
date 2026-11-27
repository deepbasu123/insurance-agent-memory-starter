import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import type { ShopperState } from '../types';

export interface ShopperStateHook {
  data: ShopperState | null;
  error: string | null;
  loading: boolean;
  /** Reloads memory and conversations. Resolves with the new state, or null if the request failed. */
  refresh: () => Promise<ShopperState | null>;
}

/**
 * Memory entries and conversations for one shopper, from GET /api/state.
 * Responses for a previous shopper are dropped if the selection has changed since.
 */
export function useShopperState(persona: string | null): ShopperStateHook {
  const [data, setData] = useState<ShopperState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!persona) return undefined;
    const controller = new AbortController();
    api
      .state(persona, controller.signal)
      .then((next) => {
        setData(next);
        setError(null);
        setLoadedFor(persona);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorMessage(err));
        setLoadedFor(persona);
      });
    return () => controller.abort();
  }, [persona]);

  const refresh = useCallback(async () => {
    if (!persona) return null;
    try {
      const next = await api.state(persona);
      setData(next);
      setError(null);
      setLoadedFor(persona);
      return next;
    } catch (err: unknown) {
      setError(errorMessage(err));
      return null;
    }
  }, [persona]);

  // Data belongs to the shopper it was loaded for. Anything older is treated as loading.
  const current = persona !== null && loadedFor === persona;
  return {
    data: current ? data : null,
    error: current ? error : null,
    loading: persona !== null && !current,
    refresh,
  };
}
