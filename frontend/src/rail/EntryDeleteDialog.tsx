import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { MemoryActions } from '../components/memory/useMemoryActions';

export interface EntryDeleteDialogProps {
  actions: MemoryActions;
  name: string;
}

/** Confirms the removal of one memory entry. The raw conversations are kept, as the copy says. */
export function EntryDeleteDialog({ actions, name }: EntryDeleteDialogProps) {
  return (
    <ConfirmDialog
      open={actions.pending !== null}
      title={`Delete ${actions.pending?.path ?? 'this entry'}?`}
      body={
        <>
          <p>
            This entry is removed from {name}&apos;s memory. The raw conversations stay in the session store.
          </p>
          {actions.error ? (
            <p role="alert" style={{ color: 'var(--ui-danger)' }}>
              {actions.error}
            </p>
          ) : null}
        </>
      }
      confirmLabel="Delete entry"
      tone="danger"
      busy={actions.busy}
      onConfirm={() => void actions.confirmDelete()}
      onCancel={() => {
        if (!actions.busy) actions.cancelDelete();
      }}
    />
  );
}
