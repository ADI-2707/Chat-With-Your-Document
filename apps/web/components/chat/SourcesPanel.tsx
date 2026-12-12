'use client';

import type { CitationDto } from '@lens/shared';
import { useEffect, useRef } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CloseIcon } from '@/components/ui/icons';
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
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement && asideRef.current?.contains(activeEl)) {
        activeEl.blur();
      }
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] transition-opacity duration-(--duration-base) ease-(--ease-out) xl:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />
      <aside
        ref={asideRef}
        aria-label="Cited sources"
        aria-hidden={!open}
        inert={!open ? true : undefined}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-[380px] flex-col overflow-hidden border-(--color-border) bg-(--color-surface) transition-[width,transform,opacity,border-color] duration-(--duration-base) ease-(--ease-out) xl:static xl:z-auto xl:shrink-0 xl:translate-x-0',
          open
            ? 'translate-x-0 border-l opacity-100 shadow-(--shadow-float) xl:w-(--sources-panel-width) xl:shadow-none'
            : 'pointer-events-none translate-x-full border-l-0 opacity-0 shadow-none xl:w-0',
        )}
      >
        <div className="flex h-full w-full flex-col xl:w-(--sources-panel-width)">
          <div className="flex items-center justify-between border-b border-(--color-border) px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">
                Sources
              </h2>
              {citations.length > 0 ? <Badge variant="processing">{citations.length}</Badge> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sources"
              className="inline-flex h-8 items-center gap-1 rounded-(--radius-sm) px-2 text-[length:var(--text-small)] text-(--color-text-secondary) transition-colors hover:bg-(--color-danger-soft) hover:text-(--color-danger) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) cursor-pointer"
            >
              <CloseIcon />
              <span>Close</span>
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
                      'space-y-2 p-4 transition-colors',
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
        </div>
      </aside>
    </>
  );
}
