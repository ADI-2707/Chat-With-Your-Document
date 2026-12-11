'use client';

import type { CitationDto } from '@lens/shared';
import { cn } from '@/lib/cn';

function truncateTitle(title: string): string {
  return title.length > 18 ? `${title.slice(0, 17)}…` : title;
}

export function CitationChip({
  marker,
  citation,
  selected,
  onSelect,
}: {
  marker: number;
  citation?: CitationDto;
  selected?: boolean;
  onSelect?: (marker: number) => void;
}) {
  const isDeleted = !citation || !citation.documentId;
  const isSuperseded = Boolean(citation?.superseded);

  const label = isDeleted
    ? 'source deleted'
    : [
        truncateTitle(citation.documentTitle ?? 'Document'),
        citation.versionNo ? `v${citation.versionNo}${isSuperseded ? ' (replaced)' : ''}` : null,
        citation.pageFrom !== null
          ? citation.pageTo && citation.pageTo !== citation.pageFrom
            ? `p.${citation.pageFrom}-${citation.pageTo}`
            : `p.${citation.pageFrom}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const ariaLabel = isDeleted
    ? `Source ${marker}: source deleted`
    : `Source ${marker}: ${citation.documentTitle ?? 'Document'}, version ${citation.versionNo ?? 1}${
        citation.pageFrom !== null ? `, page ${citation.pageFrom}` : ''
      }`;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(marker)}
      title={citation?.snippet ?? ariaLabel}
      aria-label={ariaLabel}
      className={cn(
        'mx-0.5 inline-flex items-center rounded-[--radius-pill] px-2 py-0.5 align-baseline font-mono text-[length:var(--text-micro)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-focus] cursor-pointer',
        isDeleted
          ? 'bg-[--color-surface-muted] text-[--color-text-muted] line-through'
          : isSuperseded
            ? 'bg-[--color-warning-soft] text-[--color-warning]'
            : 'bg-[--color-citation] text-[--color-citation-text] hover:bg-[--color-vl-blue-100]',
        selected ? 'ring-2 ring-[--color-focus]' : '',
      )}
    >
      {label}
    </button>
  );
}
