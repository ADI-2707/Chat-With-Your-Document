'use client';

import { ERROR_MESSAGES, type DocumentListItem, type ErrorCode } from '@lens/shared';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { UiLock } from '@/components/ui/UiLock';
import { StatusBadge } from './StatusBadge';

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatFileType(mimeType: string, originalName: string): string {
  if (mimeType === 'application/pdf') {
    return 'PDF';
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'DOCX';
  }
  if (mimeType === 'text/markdown') {
    return 'MD';
  }
  if (mimeType === 'text/plain') {
    return 'TXT';
  }
  const ext = originalName.split('.').pop()?.trim().toUpperCase();
  return ext && ext.length <= 5 ? ext : 'FILE';
}

export function DocumentRow({
  doc,
  onRename,
  onRetry,
  onDelete,
  busyDelete,
  busyRetry,
  busyRename = false,
}: {
  doc: DocumentListItem;
  onRename: (id: string, title: string) => void;
  onRetry: (id: string, versionId: string) => void;
  onDelete: (id: string) => void;
  busyDelete: boolean;
  busyRetry: boolean;
  busyRename?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(doc.title);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const active = doc.processingVersion ?? doc.currentVersion;
  const warnings = doc.currentVersion?.warnings ?? [];

  function submitRename(event: FormEvent) {
    event.preventDefault();
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== doc.title) {
      onRename(doc.id, trimmed);
    }
    setEditing(false);
  }

  const failedErrorText =
    active?.status === 'failed' && active.errorCode
      ? (ERROR_MESSAGES[active.errorCode as ErrorCode] ?? ERROR_MESSAGES.PARSE_FAILED)
      : null;

  return (
    <Card className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          {editing ? (
            <UiLock locked={busyRename}>
              <form onSubmit={submitRename} className="flex items-center gap-2">
                <Input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  aria-label="Document title"
                  className="h-8 max-w-sm"
                  autoFocus
                />
                <Button type="submit" size="sm" loading={busyRename}>
                  Save
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraftTitle(doc.title);
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </form>
            </UiLock>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="min-w-0 truncate text-[length:var(--text-h3)] font-medium text-(--color-text)">
                {doc.title}
              </h2>
              {active ? (
                <span className="shrink-0 rounded-(--radius-sm) bg-(--color-surface-muted) px-1.5 py-0.5 font-mono text-[length:var(--text-micro)] font-medium text-(--color-text-secondary)">
                  {formatFileType(active.mimeType, active.originalName)}
                </span>
              ) : null}
              {active ? (
                <span className="shrink-0 font-mono text-[length:var(--text-micro)] text-(--color-text-muted)">
                  v{active.versionNo}
                </span>
              ) : null}
              {active ? (
                <span className="shrink-0">
                  <StatusBadge status={active.status} />
                </span>
              ) : null}
            </div>
          )}

          {doc.currentVersion ? (
            <div className="flex flex-wrap items-center gap-3 text-[length:var(--text-small)] text-(--color-text-secondary)">
              <span className="font-mono">{formatBytes(doc.currentVersion.byteSize)}</span>
              {doc.currentVersion.pageCount !== null ? (
                <span>{doc.currentVersion.pageCount} pages</span>
              ) : null}
              <a
                href={`/api/documents/${doc.id}/versions/${doc.currentVersion.id}/file`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-(--color-brand-text) hover:underline"
              >
                Open file ↗
              </a>
            </div>
          ) : null}

          {doc.processingVersion && doc.currentVersion ? (
            <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              v{doc.currentVersion.versionNo} remains active until v
              {doc.processingVersion.versionNo} finishes.
            </p>
          ) : null}
        </div>

        <UiLock
          locked={busyDelete || busyRetry || busyRename}
          className="border-t border-(--color-border)/60 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0"
        >
          <div className="flex flex-wrap items-center gap-2">
            {doc.currentVersion?.status === 'ready' ? (
              <>
                <Link
                  href={`/chat?docId=${doc.id}`}
                  className="inline-flex h-8 items-center rounded-(--radius-md) border border-(--color-border) bg-(--color-surface) px-3 text-[length:var(--text-small)] font-medium text-(--color-text) transition-colors hover:bg-(--color-surface-subtle)"
                >
                  Ask
                </Link>
                <Link
                  href={`/chat?docId=${doc.id}&prompt=${encodeURIComponent('Summarize this document')}`}
                  className="inline-flex h-8 items-center rounded-(--radius-md) border border-(--color-border) bg-(--color-surface) px-3 text-[length:var(--text-small)] font-medium text-(--color-text) transition-colors hover:bg-(--color-surface-subtle)"
                >
                  Summarize
                </Link>
              </>
            ) : null}
            {active?.status === 'failed' ? (
              <Button
                variant="secondary"
                size="sm"
                loading={busyRetry}
                onClick={() => onRetry(doc.id, active.id)}
              >
                Retry
              </Button>
            ) : null}
            {!editing ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraftTitle(doc.title);
                  setEditing(true);
                }}
              >
                Rename
              </Button>
            ) : null}
            <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
        </UiLock>
      </div>

      {failedErrorText ? <Alert>{failedErrorText}</Alert> : null}

      {warnings.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {warnings.map((warn, idx) => (
            <Badge key={`${warn.code}-${idx}`} variant="warning">
              {warn.code === 'NO_TEXT_LAYER' && warn.pages?.length
                ? `Pages ${warn.pages.join(', ')} appear scanned (no text layer)`
                : (warn.message ?? warn.code)}
            </Badge>
          ))}
        </div>
      ) : null}

      <Dialog
        open={confirmDelete}
        onClose={() => {
          if (!busyDelete) {
            setConfirmDelete(false);
          }
        }}
        title="Delete document permanently?"
      >
        <UiLock locked={busyDelete} showOverlay label="Deleting document…">
          <div className="space-y-4">
            <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              Deleting <span className="font-medium text-(--color-text)">{doc.title}</span> removes
              the file, all versions, embeddings, and redacts any chat answers that cited it.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={busyDelete}
                onClick={() => {
                  onDelete(doc.id);
                  setConfirmDelete(false);
                }}
              >
                Delete document
              </Button>
            </div>
          </div>
        </UiLock>
      </Dialog>
    </Card>
  );
}
