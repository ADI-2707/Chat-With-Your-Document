'use client';

import type { CitationDto } from '@lens/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';

export function SourcesPanel({
  open,
  citations,
  selectedMarker,
  onClose,
}: {
  open: boolean;
  citations: CitationDto[];
  selectedMarker: number | null;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <aside
      aria-label="Cited sources"
      className="fixed inset-y-0 right-0 z-30 flex w-[360px] max-w-full flex-col border-l border-(--color-border) bg-(--color-surface) lg:static lg:z-auto lg:shrink-0"
    >
      <div className="flex items-center justify-between border-b border-(--color-border) px-4 py-3">
        <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">Sources</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-(--radius-sm) px-2 py-1 text-[length:var(--text-small)] text-(--color-text-secondary) hover:bg-(--color-surface-muted)"
        >
          Close
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {citations.length === 0 ? (
          <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
            Click any citation chip in an answer to inspect the source passage.
          </p>
        ) : (
          citations.map((cit) => {
            const deleted = !cit.documentId || !cit.versionId;
            const fileUrl = !deleted
              ? `/api/documents/${cit.documentId}/versions/${cit.versionId}/file${
                  cit.pageFrom !== null ? `#page=${cit.pageFrom}` : ''
                }`
              : null;

            return (
              <Card
                key={`${cit.id}-${cit.marker}`}
                className={cn(
                  'space-y-2 p-4',
                  selectedMarker === cit.marker
                    ? 'border-(--color-brand) ring-2 ring-(--color-focus)'
                    : '',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[length:var(--text-micro)] font-semibold text-(--color-brand-text)">
                    [S{cit.marker}]
                  </span>
                  {deleted ? (
                    <Badge variant="neutral">Source deleted</Badge>
                  ) : cit.superseded ? (
                    <Badge variant="warning">v{cit.versionNo} (replaced)</Badge>
                  ) : (
                    <span className="font-mono text-[length:var(--text-micro)] text-(--color-text-secondary)">
                      v{cit.versionNo ?? 1}
                      {cit.pageFrom !== null ? ` · p.${cit.pageFrom}` : ''}
                    </span>
                  )}
                </div>

                {!deleted ? (
                  <>
                    <p className="text-[length:var(--text-small)] font-medium text-(--color-text)">
                      {cit.documentTitle}
                    </p>
                    {cit.snippet ? (
                      <p className="text-[length:var(--text-small)] leading-relaxed text-(--color-text-secondary)">
                        {cit.snippet}
                      </p>
                    ) : null}
                    {fileUrl && !cit.superseded ? (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[length:var(--text-small)] font-medium text-(--color-brand-text) hover:underline"
                      >
                        {cit.pageFrom !== null ? `Open page ${cit.pageFrom} ↗` : 'Open file ↗'}
                      </a>
                    ) : null}
                  </>
                ) : (
                  <p className="text-[length:var(--text-small)] text-(--color-text-muted)">
                    The document referenced by this citation was deleted.
                  </p>
                )}
              </Card>
            );
          })
        )}
      </div>
    </aside>
  );
}
