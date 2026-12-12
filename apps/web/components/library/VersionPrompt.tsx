'use client';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { UiLock } from '@/components/ui/UiLock';

export interface VersionCandidate {
  documentId: string;
  title: string;
  currentVersionNo: number;
}

export function VersionPrompt({
  open,
  candidate,
  busy,
  onClose,
  onReplace,
  onKeepBoth,
}: {
  open: boolean;
  candidate: VersionCandidate | null;
  busy: boolean;
  onClose: () => void;
  onReplace: () => void;
  onKeepBoth: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
      title="Upload as new version?"
    >
      {candidate ? (
        <UiLock locked={busy} showOverlay label="Uploading new version…">
          <div className="space-y-4">
            <p className="text-[length:var(--text-body)] text-(--color-text-secondary)">
              Is this a new version of{' '}
              <span className="font-medium text-(--color-text)">{candidate.title}</span> (v
              {candidate.currentVersionNo})? Replacing will supersede v{candidate.currentVersionNo}{' '}
              once the new version finishes indexing.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" size="sm" disabled={busy} onClick={onKeepBoth}>
                Keep both as separate documents
              </Button>
              <Button variant="primary" size="sm" loading={busy} onClick={onReplace}>
                Replace with new version
              </Button>
            </div>
          </div>
        </UiLock>
      ) : null}
    </Dialog>
  );
}
