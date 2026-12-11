'use client';

import type { CitationDto, DocumentListItem, MessageDto, UnverifiedSentence } from '@lens/shared';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { MarkdownSafe } from './MarkdownSafe';
import { NotFoundCard } from './NotFoundCard';

export type ChatMessageItem = MessageDto & {
  unverifiedSentences?: UnverifiedSentence[];
  closestPassages?: Array<{
    documentId: string;
    documentTitle: string;
    versionId: string;
    versionNo: number;
    pageFrom: number | null;
    pageTo: number | null;
    snippet: string;
    score: number;
  }>;
};

export function MessageList({
  messages,
  streamingContent,
  streamingCitations,
  statusStage,
  selectedMarker,
  onSelectCitation,
}: {
  messages: ChatMessageItem[];
  streamingContent: string | null;
  streamingCitations: CitationDto[];
  statusStage: string | null;
  selectedMarker: number | null;
  onSelectCitation: (citations: CitationDto[], marker: number) => void;
}) {
  return (
    <div className="space-y-4">
      {messages.map((msg) => {
        if (msg.role === 'user') {
          return (
            <div key={msg.id} className="flex justify-end">
              <div className="max-w-[72ch] rounded-(--radius-lg) bg-(--color-brand) px-4 py-2.5 text-[length:var(--text-body)] text-(--color-on-brand)">
                {msg.content}
              </div>
            </div>
          );
        }

        if (msg.kind === 'not_found') {
          return (
            <NotFoundCard
              key={msg.id}
              message={msg.content}
              closestPassages={msg.closestPassages}
            />
          );
        }

        if (msg.kind === 'redacted') {
          return (
            <Card key={msg.id} className="bg-(--color-surface-muted) text-(--color-text-secondary)">
              <p className="text-[length:var(--text-small)] italic">{msg.content}</p>
            </Card>
          );
        }

        return (
          <Card
            key={msg.id}
            className={cn(
              'space-y-2',
              msg.kind === 'fallback_passages' ? 'border-(--color-warning)' : '',
            )}
          >
            {msg.kind === 'fallback_passages' ? (
              <p className="text-[length:var(--text-micro)] font-medium uppercase tracking-[0.06em] text-(--color-warning)">
                Fallback passages mode
              </p>
            ) : null}
            <MarkdownSafe
              content={msg.content}
              citations={msg.citations}
              unverifiedSentences={msg.unverifiedSentences}
              selectedMarker={selectedMarker}
              onSelectCitation={(marker) => onSelectCitation(msg.citations, marker)}
            />
          </Card>
        );
      })}

      {statusStage || streamingContent !== null ? (
        <Card className="space-y-2">
          {statusStage ? (
            <p
              aria-live="polite"
              className="text-[length:var(--text-small)] text-(--color-text-secondary)"
            >
              {statusStage === 'searching'
                ? 'Searching your documents…'
                : statusStage === 'reading'
                  ? 'Reading top passages…'
                  : 'Writing cited answer…'}
            </p>
          ) : null}
          {streamingContent ? (
            <MarkdownSafe
              content={streamingContent}
              citations={streamingCitations}
              selectedMarker={selectedMarker}
              onSelectCitation={(marker) => onSelectCitation(streamingCitations, marker)}
            />
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

export function DocScopePicker({
  documents,
  selectedIds,
  onChange,
}: {
  documents: DocumentListItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const readyDocs = documents.filter((d) => d.currentVersion?.status === 'ready');
  if (readyDocs.length === 0) {
    return null;
  }

  const allSelected = selectedIds.length === 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange([])}
        className={cn(
          'rounded-(--radius-pill) px-2.5 py-1 text-[length:var(--text-micro)] font-medium transition-colors cursor-pointer',
          allSelected
            ? 'bg-(--color-brand) text-(--color-on-brand)'
            : 'bg-(--color-surface-muted) text-(--color-text-secondary) hover:text-(--color-text)',
        )}
      >
        All documents
      </button>
      {readyDocs.map((doc) => {
        const active = selectedIds.includes(doc.id);
        return (
          <button
            key={doc.id}
            type="button"
            onClick={() => {
              if (active) {
                onChange(selectedIds.filter((id) => id !== doc.id));
              } else {
                onChange([...selectedIds, doc.id].slice(0, 20));
              }
            }}
            className={cn(
              'max-w-[180px] truncate rounded-(--radius-pill) px-2.5 py-1 text-[length:var(--text-micro)] font-medium transition-colors cursor-pointer',
              active
                ? 'bg-(--color-brand-soft) text-(--color-brand-text) ring-1 ring-(--color-brand)'
                : 'bg-(--color-surface-muted) text-(--color-text-secondary) hover:text-(--color-text)',
            )}
            title={doc.title}
          >
            {doc.title}
          </button>
        );
      })}
    </div>
  );
}
