import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import type { Bootstrap } from '../types';

export interface BootstrapState {
  data: Bootstrap | null;
  error: string | null;
  loading: boolean;
  retry: () => void;
}

/** Loads the app's static configuration once: personas, models, the story and SQL query list. */
export function useBootstrap(): BootstrapState {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api
      .bootstrap(controller.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, error, loading: !data && !error, retry };
}
