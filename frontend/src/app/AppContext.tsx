import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, errorMessage } from '../api';
import type { Bootstrap, DreamStatus, GuideStep, Persona, SiteSkin, SqlQueryDescriptor, WorkspaceLink } from '../types';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

/** Pipeline states that mean a run is still going. */
export const IN_FLIGHT = new Set(['RUNNING', 'PENDING', 'QUEUED', 'STARTING']);
/** While a run is in flight the status is polled every 6 seconds. */
const DREAM_POLL_MS = 6000;
/** Idle poll, so runs started elsewhere show up without a reload. */
const SLOW_DREAM_POLL_MS = 30000;
/** After a run ends, keep polling this long for its diff, which the backend writes a moment later. */
const AWAIT_DIFF_MS = 120000;
const BTS_KEY = 'insurance-demo.behind-the-scenes';

function readBts(): boolean {
  try {
    return window.localStorage.getItem(BTS_KEY) !== 'off';
  } catch {
    return true;
  }
}

export interface AppContextValue {
  site: SiteSkin;
  models: Bootstrap['models'];
  personas: Persona[];
  personaInfo: (id: string) => Persona | undefined;
  persona: string;
  setPersona: (id: string) => void;
  sqlQueries: SqlQueryDescriptor[];
  links: Record<string, WorkspaceLink>;
  guide: GuideStep[];
  evaluationEnabled: boolean;
  workspaceHost: string;

  /** Behind the scenes: the activity inside the chat and the rail. Default on. Persisted. */
  bts: boolean;
  setBts: (value: boolean) => void;

  /** Presenter guide: the step the strip will run next, and whether the strip is collapsed. */
  guideIndex: number;
  setGuideIndex: (index: number) => void;
  guideRunStart: number;
  setGuideRunStart: (at: number) => void;
  pendingGuideStep: { position: number; previousAttempt: string | undefined } | null;
  setPendingGuideStep: (step: { position: number; previousAttempt: string | undefined } | null) => void;
  guideCollapsed: boolean;
  setGuideCollapsed: (value: boolean) => void;

  toasts: Toast[];
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;

  /** The SQL sheet. Null when closed. queryId selects a tab. */
  sqlSheet: { queryId?: string } | null;
  openSql: (queryId?: string) => void;
  closeSql: () => void;

  /** The shopper whose reset is awaiting confirmation. Null when no reset is pending. */
  resetFor: string | null;
  requestReset: (persona: string) => void;
  closeReset: () => void;

  /** Latest pipeline status. Polled every 6 seconds while a run is in flight. */
  dream: DreamStatus | null;
  dreamError: string | null;
  dreamRunning: boolean;
  /** Seconds elapsed in the current run, ticking while it runs. 0 when there is no run. */
  dreamElapsedS: number;
  /** Increments once each time a run finishes. Listen to it to refresh memory. */
  dreamFinishCount: number;
  refreshDream: () => Promise<DreamStatus | null>;
}

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  bootstrap: Bootstrap;
  site: SiteSkin;
  /** True once /api/health reports the memory stores are ready. Polling only starts then. */
  storesReady: boolean;
  children: ReactNode;
}

export function AppProvider({ bootstrap, site, storesReady, children }: AppProviderProps) {
  const personas = bootstrap.personas;
  const [persona, setPersona] = useState<string>(personas[0]?.id ?? 'maya');
  const [bts, setBtsState] = useState<boolean>(readBts);
  const [guideIndex, setGuideIndex] = useState(0);
  const [guideRunStart, setGuideRunStart] = useState(0);
  const [pendingGuideStep, setPendingGuideStep] = useState<AppContextValue['pendingGuideStep']>(null);
  const [guideCollapsed, setGuideCollapsed] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextToastId = useRef(1);
  const [sqlSheet, setSqlSheet] = useState<{ queryId?: string } | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);

  const [dream, setDream] = useState<DreamStatus | null>(null);
  const [dreamFetchedAt, setDreamFetchedAt] = useState(() => Date.now());
  const [dreamError, setDreamError] = useState<string | null>(null);
  const [dreamFinishCount, setDreamFinishCount] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [awaitingDiff, setAwaitingDiff] = useState(false);
  const wasInFlight = useRef(false);

  const setBts = useCallback((value: boolean) => {
    setBtsState(value);
    try {
      window.localStorage.setItem(BTS_KEY, value ? 'on' : 'off');
    } catch {
      // Storage can be unavailable (private mode). The switch still works for this page.
    }
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextToastId.current;
      nextToastId.current += 1;
      setToasts((list) => [...list.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismissToast(id), 5200);
    },
    [dismissToast],
  );

  const refreshDream = useCallback(async (): Promise<DreamStatus | null> => {
    try {
      const next = await api.dream();
      const inFlight = next.current !== null && IN_FLIGHT.has(next.current.state);
      if (wasInFlight.current && !inFlight) {
        setDreamFinishCount((count) => count + 1);
        if (next.diff === null) setAwaitingDiff(true);
      }
      wasInFlight.current = inFlight;
      if (next.diff !== null) setAwaitingDiff(false);
      setDream(next);
      setDreamFetchedAt(Date.now());
      setDreamError(null);
      return next;
    } catch (err: unknown) {
      setDreamError(errorMessage(err));
      return null;
    }
  }, []);

  const running = dream?.current != null && IN_FLIGHT.has(dream.current.state);

  useEffect(() => {
    if (storesReady) void refreshDream();
  }, [storesReady, refreshDream]);

  useEffect(() => {
    if (!storesReady || !(running || awaitingDiff)) return undefined;
    const id = window.setInterval(() => void refreshDream(), DREAM_POLL_MS);
    return () => window.clearInterval(id);
  }, [storesReady, running, awaitingDiff, refreshDream]);

  useEffect(() => {
    if (!storesReady) return undefined;
    const id = window.setInterval(() => void refreshDream(), SLOW_DREAM_POLL_MS);
    return () => window.clearInterval(id);
  }, [storesReady, refreshDream]);

  useEffect(() => {
    if (!awaitingDiff) return undefined;
    const id = window.setTimeout(() => setAwaitingDiff(false), AWAIT_DIFF_MS);
    return () => window.clearTimeout(id);
  }, [awaitingDiff]);

  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const dreamElapsedS = useMemo(() => {
    const current = dream?.current;
    if (!current) return 0;
    const base = current.elapsed_s ?? 0;
    return running ? base + Math.max(0, clock - dreamFetchedAt) / 1000 : base;
  }, [dream, running, clock, dreamFetchedAt]);

  const openSql = useCallback((queryId?: string) => setSqlSheet({ queryId }), []);
  const closeSql = useCallback(() => setSqlSheet(null), []);
  const requestReset = useCallback((target: string) => setResetFor(target), []);
  const closeReset = useCallback(() => setResetFor(null), []);

  const personaInfo = useCallback((id: string) => personas.find((item) => item.id === id), [personas]);

  const value = useMemo<AppContextValue>(
    () => ({
      site,
      models: bootstrap.models,
      personas,
      personaInfo,
      persona,
      setPersona,
      sqlQueries: bootstrap.sql_queries,
      links: bootstrap.links ?? {},
      guide: bootstrap.guide ?? [],
      evaluationEnabled: bootstrap.evaluation_enabled ?? false,
      workspaceHost: bootstrap.workspace_host,
      bts,
      setBts,
      guideIndex,
      setGuideIndex,
      guideRunStart,
      setGuideRunStart,
      pendingGuideStep,
      setPendingGuideStep,
      guideCollapsed,
      setGuideCollapsed,
      toasts,
      toast,
      dismissToast,
      sqlSheet,
      openSql,
      closeSql,
      resetFor,
      requestReset,
      closeReset,
      dream,
      dreamError,
      dreamRunning: running,
      dreamElapsedS,
      dreamFinishCount,
      refreshDream,
    }),
    [
      site,
      personas,
      personaInfo,
      persona,
      bootstrap,
      bts,
      setBts,
      guideIndex,
      guideRunStart,
      pendingGuideStep,
      guideCollapsed,
      toasts,
      toast,
      dismissToast,
      sqlSheet,
      openSql,
      closeSql,
      resetFor,
      requestReset,
      closeReset,
      dream,
      dreamError,
      running,
      dreamElapsedS,
      dreamFinishCount,
      refreshDream,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
