import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { ChatProvider, useChat } from '../chat/ChatContext';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { InlineError } from '../components/ui/InlineError';
import { Spinner } from '../components/ui/Spinner';
import { Toaster } from '../components/ui/Toaster';
import { SqlSheet } from '../components/sql/SqlSheet';
import { useBootstrap } from '../state/useBootstrap';
import { useHealth, type HealthState } from '../state/useHealth';
import { applySite, isSkin, requestedSite } from '../site/skin';
import { AssistantPage } from '../views/AssistantPage';
import { HowItWorksPage } from '../views/HowItWorksPage';
import { SlidesPage } from '../views/SlidesPage';
import type { SiteSkin } from '../types';
import { AppProvider, useApp } from './AppContext';
import { DemoBar } from './DemoBar';
import { Sidebar } from './Sidebar';
import { useRoute } from './router';
import styles from './AppShell.module.css';

export default function App() {
  const bootstrap = useBootstrap();
  const health = useHealth();
  // A skin named in the URL or saved in this browser wins. Otherwise the backend's default applies.
  const [explicit] = useState<SiteSkin | null>(() => requestedSite());
  const site: SiteSkin = explicit ?? (isSkin(bootstrap.data?.site_default) ? (bootstrap.data?.site_default as SiteSkin) : 'uk');

  useEffect(() => {
    applySite(site);
  }, [site]);

  if (!bootstrap.data) {
    return (
      <div className={styles.pageStart}>
        {bootstrap.error ? (
          <InlineError title="The demo could not start" message={bootstrap.error} onRetry={bootstrap.retry} />
        ) : (
          <p className={styles.loading} role="status">
            <Spinner />
            Loading the demo
          </p>
        )}
      </div>
    );
  }

  const storesReady = health.data?.stores_ready === true;
  return (
    <AppProvider bootstrap={bootstrap.data} site={site} storesReady={storesReady}>
      <ChatProvider defaultModel={bootstrap.data.default_model}>
        <Shell storesReady={storesReady} health={health} />
      </ChatProvider>
    </AppProvider>
  );
}

interface ShellProps {
  storesReady: boolean;
  health: HealthState;
}

function Shell({ storesReady, health }: ShellProps) {
  const route = useRoute();
  return (
    <div className={styles.app} data-route={route}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <Sidebar />
      <DemoBar />
      <main id="main" className={styles.main} tabIndex={-1}>
        {route === 'slides' ? (
          // The slides are static, so they do not wait for the memory stores.
          <SlidesPage />
        ) : storesReady ? (
          route === 'how' ? (
            <HowItWorksPage />
          ) : (
            <AssistantPage />
          )
        ) : (
          <StoresGate health={health} />
        )}
      </main>
      <ResetDialog />
      <SqlSheet />
      <Toaster />
    </div>
  );
}

/** Shown until the memory stores are ready. Calm, and it keeps checking. */
function StoresGate({ health }: { health: HealthState }) {
  if (health.data?.setup_error) {
    return (
      <div className={styles.gate}>
        <InlineError title="The memory stores could not be opened" message={health.data.setup_error} onRetry={health.refresh} retryLabel="Check again" />
      </div>
    );
  }
  if (health.error && !health.data) {
    return (
      <div className={styles.gate}>
        <InlineError title="The app cannot reach the server" message={health.error} onRetry={health.refresh} retryLabel="Check again" />
      </div>
    );
  }
  const steps = health.data?.setup_log ?? [];
  return (
    <section className={styles.gate} aria-labelledby="gate-title">
      <div className={styles.gateCard}>
        <p className={styles.loading} role="status">
          <Spinner />
          <span id="gate-title" className={styles.gateTitle}>
            Preparing the memory stores
          </span>
        </p>
        <p className={styles.gateBody}>
          The session store, memory store and pipeline are opened on first start. This page checks again every few seconds.
        </p>
        {steps.length > 0 ? (
          <ol className={styles.gateSteps}>
            {steps.map((item, index) => (
              <li key={`${item.step}-${index}`}>
                <span className="mono">{item.step}</span> {item.detail}
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}

/** Reset for one shopper. Liam's copy says his seeded history can be restored. */
function ResetDialog() {
  const { resetFor, closeReset, personaInfo, toast, guide, setGuideIndex } = useApp();
  const { clearPersona } = useChat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = resetFor ? (personaInfo(resetFor)?.name ?? resetFor) : '';
  const first = name.split(' ')[0];
  const isLiam = resetFor === 'liam';

  const confirm = async () => {
    if (!resetFor) return;
    setBusy(true);
    setError(null);
    try {
      await api.forget(resetFor);
      clearPersona(resetFor);
      // Resetting the shopper the story starts with starts the story again.
      if (guide[0]?.persona === resetFor) setGuideIndex(0);
      toast(`${first}'s memory is reset. This chat is cleared.`, 'success');
      closeReset();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open={resetFor !== null}
      title={isLiam ? "Reset Liam's memory?" : `Reset ${first}'s memory?`}
      body={
        <>
          {isLiam ? (
            <p>
              Liam&apos;s seeded history is removed from the stores, and this chat is cleared. You can restore the history
              afterwards from the rail. Restoring takes about 4 minutes.
            </p>
          ) : (
            <p>Her saved memory and her conversations are deleted from the stores, and this chat is cleared. The app has no undo for this.</p>
          )}
          {error ? (
            <p role="alert" style={{ color: 'var(--ui-danger)' }}>
              {error}
            </p>
          ) : null}
        </>
      }
      confirmLabel={isLiam ? "Remove Liam's history" : 'Reset memory'}
      tone="danger"
      busy={busy}
      onConfirm={() => void confirm()}
      onCancel={() => {
        if (busy) return;
        setError(null);
        closeReset();
      }}
    />
  );
}
