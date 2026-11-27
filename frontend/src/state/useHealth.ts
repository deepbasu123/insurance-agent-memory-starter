import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import type { Health } from '../types';

export interface HealthState {
  data: Health | null;
  /** A transport or server error from the last health check. Null when the check worked. */
  error: string | null;
  refresh: () => void;
}

const POLL_MS = 3000;

/**
 * Polls /api/health until the memory stores are ready. Once they are, the poll stops.
 * A setup error does not clear by itself, so the check slows down and the user can retry.
 */
export function useHealth(): HealthState {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const ready = data?.stores_ready === true;

  useEffect(() => {
    if (ready) return undefined;
    const controller = new AbortController();
    api
      .health(controller.signal)
      .then((next) => {
        setData(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [ready, tick]);

  useEffect(() => {
    if (ready) return undefined;
    const delay = data?.setup_error ? POLL_MS * 4 : POLL_MS;
    const timer = window.setTimeout(() => setTick((n) => n + 1), delay);
    return () => window.clearTimeout(timer);
  }, [ready, data, error, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  return { data, error, refresh };
}
