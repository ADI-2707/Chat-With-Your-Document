'use client';

import type { SseClosestPassage } from '@lens/shared';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';

export function NotFoundCard({
  message,
  closestPassages = [],
}: {
  message: string;
  closestPassages?: SseClosestPassage[];
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="border-[--color-border] bg-[--color-surface] space-y-3">
      <p className="font-medium text-[--color-text]">{message}</p>
      <p className="text-[length:var(--text-small)] text-[--color-text-secondary]">
        Try rephrasing your question, or check that the right document is selected in the scope
        picker.
      </p>

      {closestPassages.length > 0 ? (
        <div className="border-t border-[--color-border] pt-3">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-[length:var(--text-small)] font-medium text-[--color-brand-text] hover:underline"
          >
            {expanded ? 'Hide closest passages' : `Closest passages (${closestPassages.length})`}
          </button>

          {expanded ? (
            <div className="mt-3 space-y-2">
              {closestPassages.map((passage, idx) => (
                <div
                  key={`${passage.versionId}-${idx}`}
                  className="rounded-[--radius-md] bg-[--color-surface-muted] p-3 text-[length:var(--text-small)]"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[length:var(--text-micro)] text-[--color-text-secondary]">
                    <span>
                      {passage.documentTitle} · v{passage.versionNo}
                      {passage.pageFrom !== null ? ` · p.${passage.pageFrom}` : ''}
                    </span>
                    <a
                      href={`/api/documents/${passage.documentId}/versions/${passage.versionId}/file${
                        passage.pageFrom !== null ? `#page=${passage.pageFrom}` : ''
                      }`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[--color-brand-text] hover:underline"
                    >
                      Open ↗
                    </a>
                  </div>
                  <p className="mt-1 text-[--color-text-secondary]">{passage.snippet}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
