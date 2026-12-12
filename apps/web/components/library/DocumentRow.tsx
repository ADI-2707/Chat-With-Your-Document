'use client';

import {
  ERROR_MESSAGES,
  type DocumentListItem,
  type ErrorCode,
  type OutlineItem,
} from '@lens/shared';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { UiLock } from '@/components/ui/UiLock';
import { documentsApi } from '@/lib/api';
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

export function DocumentRow({
  doc,
  onRename,
  onRetry,
  onDelete,
  busyDelete,
  busyRetry,
}: {
  doc: DocumentListItem;
  onRename: (id: string, title: string) => void;
  onRetry: (id: string, versionId: string) => void;
  onDelete: (id: string) => void;
  busyDelete: boolean;
  busyRetry: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(doc.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [outlineLoading, setOutlineLoading] = useState(false);
  const [outlineError, setOutlineError] = useState(false);
  const [outlineState, setOutlineState] = useState<{
    versionId: string;
    items: OutlineItem[];
  } | null>(null);

  const active = doc.processingVersion ?? doc.currentVersion;
  const warnings = doc.currentVersion?.warnings ?? [];
  const currentVersionId = doc.currentVersion?.id ?? null;

  async function toggleOutline() {
    if (outlineOpen) {
      setOutlineOpen(false);
      return;
    }
    setOutlineOpen(true);
    if (!currentVersionId || outlineState?.versionId === currentVersionId) {
      return;
    }
    setOutlineLoading(true);
    setOutlineError(false);
    try {
      const detail = await documentsApi.get(doc.id);
      setOutlineState({ versionId: currentVersionId, items: detail.outline });
    } catch {
      setOutlineError(true);
    } finally {
      setOutlineLoading(false);
    }
  }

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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          {editing ? (
            <form onSubmit={submitRename} className="flex items-center gap-2">
              <Input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                aria-label="Document title"
                className="h-8 max-w-sm"
                autoFocus
              />
              <Button type="submit" size="sm">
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
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[length:var(--text-h3)] font-medium text-(--color-text)">
                {doc.title}
              </h2>
              {active ? (
                <span className="font-mono text-[length:var(--text-micro)] text-(--color-text-secondary)">
                  v{active.versionNo}
                </span>
              ) : null}
              {active ? <StatusBadge status={active.status} /> : null}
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

        <UiLock locked={busyDelete || busyRetry}>
          <div className="flex flex-wrap items-center gap-2">
            {doc.currentVersion?.status === 'ready' ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => void toggleOutline()}>
                  {outlineOpen ? 'Hide outline' : 'Outline'}
                </Button>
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

      {failedErrorText ? (
        <div
          role="alert"
          className="rounded-(--radius-md) bg-(--color-danger-soft) px-3 py-2 text-[length:var(--text-small)] text-(--color-danger)"
        >
          {failedErrorText}
        </div>
      ) : null}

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

      {outlineOpen && doc.currentVersion?.status === 'ready' ? (
        <div className="rounded-(--radius-md) border border-(--color-border) bg-(--color-surface-subtle) px-3 py-2.5 text-[length:var(--text-small)]">
          {outlineLoading ? (
            <Skeleton lines={3} />
          ) : outlineError ? (
            <p className="text-(--color-danger)">Unable to load document outline.</p>
          ) : (outlineState?.items ?? []).length === 0 ? (
            <p className="text-(--color-text-secondary)">
              No section headings detected in this document.
            </p>
          ) : (
            <ul className="space-y-1">
              {(outlineState?.items ?? []).map((item, idx) => (
                <li
                  key={`${item.level}-${item.text}-${idx}`}
                  className={item.level >= 2 ? 'pl-4' : ''}
                >
                  <Link
                    href={`/chat?docId=${doc.id}&prompt=${encodeURIComponent(
                      `What does "${item.text}" say?`,
                    )}`}
                    className="inline-flex items-center gap-2 text-(--color-brand-text) hover:underline"
                  >
                    <span>{item.text}</span>
                    {item.page !== undefined ? (
                      <span className="font-mono text-[length:var(--text-micro)] text-(--color-text-muted)">
                        p.{item.page}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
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
