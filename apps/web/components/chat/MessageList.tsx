'use client';

import type { CitationDto, DocumentListItem, MessageDto, UnverifiedSentence } from '@lens/shared';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Card } from '@/components/ui/Card';
import { CheckIcon, CloseIcon, CopyIcon, SparklesIcon } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { UiLock } from '@/components/ui/UiLock';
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

function CopyAnswerButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Tooltip content={copied ? 'Copied' : 'Copy answer'} side="left">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={copied ? 'Copied answer' : 'Copy answer'}
        className="inline-flex h-7 w-7 items-center justify-center rounded-(--radius-sm) text-(--color-text-muted) transition-colors hover:bg-(--color-surface-muted) hover:text-(--color-text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) cursor-pointer"
      >
        {copied ? <CheckIcon className="text-(--color-success)" /> : <CopyIcon />}
      </button>
    </Tooltip>
  );
}

export function MessageList({
  messages,
  streamingContent,
  streamingCitations,
  statusStage,
  selectedMarker,
  latestQuestionRef,
  onSelectCitation,
}: {
  messages: ChatMessageItem[];
  streamingContent: string | null;
  streamingCitations: CitationDto[];
  statusStage: string | null;
  selectedMarker: number | null;
  latestQuestionRef?: RefObject<HTMLDivElement | null>;
  onSelectCitation: (citations: CitationDto[], marker: number) => void;
}) {
  let latestUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') {
      latestUserIndex = i;
      break;
    }
  }

  return (
    <div className="space-y-5">
      {messages.map((msg, idx) => {
        if (msg.role === 'user') {
          const isLatestUser = idx === latestUserIndex;
          return (
            <div
              key={msg.id}
              ref={isLatestUser ? latestQuestionRef : undefined}
              data-latest-question={isLatestUser ? 'true' : undefined}
              className="flex scroll-mt-4 justify-end"
            >
              <div className="max-w-[90%] rounded-(--radius-lg) rounded-br-(--radius-sm) bg-(--color-brand) px-4 py-2.5 text-[length:var(--text-body)] text-(--color-on-brand) shadow-(--shadow-card) sm:max-w-[78%] md:max-w-[72ch]">
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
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
              'space-y-3 p-4 sm:p-5',
              msg.kind === 'fallback_passages' ? 'border-(--color-warning)' : '',
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-(--color-border)/60 pb-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-(--radius-sm) bg-[image:var(--gradient-vl-blue-orange)] text-white">
                  <SparklesIcon className="h-3.5 w-3.5" />
                </span>
                <span className="text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.06em] text-(--color-text-secondary)">
                  {msg.kind === 'fallback_passages' ? 'Fallback passages mode' : 'Lens Docs'}
                </span>
              </div>
              <CopyAnswerButton text={msg.content} />
            </div>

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
        <Card className="space-y-3 p-4 sm:p-5">
          {statusStage ? (
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-(--color-brand)" />
              <p
                aria-live="polite"
                className="text-[length:var(--text-small)] font-medium text-(--color-text-secondary)"
              >
                {statusStage === 'searching'
                  ? 'Searching your documents…'
                  : statusStage === 'reading'
                    ? 'Reading top passages…'
                    : 'Writing cited answer…'}
              </p>
            </div>
          ) : null}
          {streamingContent ? (
            <MarkdownSafe
              content={streamingContent}
              citations={streamingCitations}
              selectedMarker={selectedMarker}
              onSelectCitation={(marker) => onSelectCitation(streamingCitations, marker)}
            />
          ) : (
            <Skeleton lines={3} />
          )}
        </Card>
      ) : null}
    </div>
  );
}

export function DocScopePicker({
  documents,
  selectedIds,
  locked = false,
  onChange,
}: {
  documents: DocumentListItem[];
  selectedIds: string[];
  locked?: boolean;
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const readyDocs = documents.filter((d) => d.currentVersion?.status === 'ready');
  if (readyDocs.length === 0) {
    return null;
  }

  const allSelected = selectedIds.length === 0;

  function toggleDoc(docId: string) {
    if (selectedIds.includes(docId)) {
      onChange(selectedIds.filter((id) => id !== docId));
    } else {
      onChange([...selectedIds, docId].slice(0, 20));
    }
  }

  if (readyDocs.length <= 5) {
    return (
      <UiLock locked={locked}>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
          <span className="shrink-0 pr-1 text-[length:var(--text-micro)] font-medium uppercase tracking-[0.06em] text-(--color-text-muted)">
            Scope:
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            className={cn(
              'shrink-0 rounded-(--radius-pill) px-2.5 py-1 text-[length:var(--text-micro)] font-medium transition-colors cursor-pointer',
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
                onClick={() => toggleDoc(doc.id)}
                className={cn(
                  'max-w-[180px] shrink-0 truncate rounded-(--radius-pill) px-2.5 py-1 text-[length:var(--text-micro)] font-medium transition-colors cursor-pointer',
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
      </UiLock>
    );
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filteredDocs = normalizedSearch
    ? readyDocs.filter((doc) => doc.title.toLowerCase().includes(normalizedSearch))
    : readyDocs;
  const selectedDocs = readyDocs.filter((doc) => selectedIds.includes(doc.id));
  const triggerLabel = allSelected
    ? `All documents (${readyDocs.length})`
    : selectedDocs.length === 1 && selectedDocs[0]
      ? selectedDocs[0].title
      : `${selectedIds.length} documents selected`;

  return (
    <UiLock locked={locked}>
      <div ref={containerRef} className="relative flex flex-wrap items-center gap-1.5">
        <span className="shrink-0 pr-1 text-[length:var(--text-micro)] font-medium uppercase tracking-[0.06em] text-(--color-text-muted)">
          Scope:
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            'inline-flex max-w-[240px] shrink-0 items-center gap-1.5 truncate rounded-(--radius-pill) px-2.5 py-1 text-[length:var(--text-micro)] font-medium transition-colors cursor-pointer',
            allSelected
              ? 'bg-(--color-brand) text-(--color-on-brand)'
              : 'bg-(--color-brand-soft) text-(--color-brand-text) ring-1 ring-(--color-brand)',
          )}
        >
          <span className="truncate">{triggerLabel}</span>
          <span aria-hidden="true" className="text-[10px]">
            {open ? '▲' : '▼'}
          </span>
        </button>

        {!allSelected ? (
          <>
            {selectedDocs.length > 1
              ? selectedDocs.slice(0, 3).map((doc) => (
                  <span
                    key={doc.id}
                    className="inline-flex max-w-[160px] items-center gap-1 rounded-(--radius-pill) bg-(--color-surface-muted) px-2 py-0.5 text-[length:var(--text-micro)] text-(--color-text-secondary)"
                    title={doc.title}
                  >
                    <span className="truncate">{doc.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.title} from scope`}
                      onClick={() => toggleDoc(doc.id)}
                      className="shrink-0 text-(--color-text-muted) hover:text-(--color-text) cursor-pointer"
                    >
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  </span>
                ))
              : null}
            {selectedDocs.length > 3 ? (
              <span className="text-[length:var(--text-micro)] text-(--color-text-muted)">
                +{selectedDocs.length - 3} more
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => onChange([])}
              className="shrink-0 px-1.5 py-0.5 text-[length:var(--text-micro)] font-medium text-(--color-text-muted) hover:text-(--color-text) cursor-pointer"
            >
              Clear
            </button>
          </>
        ) : null}

        {open ? (
          <div
            role="dialog"
            aria-label="Filter document scope"
            className="absolute bottom-full left-0 z-30 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-(--radius-lg) border border-(--color-border) bg-(--color-surface) p-2 shadow-(--shadow-float)"
          >
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search documents…"
              aria-label="Search documents"
              className="mb-2 h-8 w-full rounded-(--radius-md) border border-(--color-border) bg-(--color-bg) px-2.5 text-[length:var(--text-small)] text-(--color-text) placeholder:text-(--color-text-muted) focus:border-(--color-brand) focus:outline-none"
            />
            <div role="listbox" aria-multiselectable="true" className="max-h-56 overflow-y-auto">
              <button
                type="button"
                role="option"
                aria-selected={allSelected}
                onClick={() => {
                  onChange([]);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-(--radius-md) px-2.5 py-1.5 text-left text-[length:var(--text-small)] transition-colors cursor-pointer',
                  allSelected
                    ? 'bg-(--color-brand-soft) font-medium text-(--color-brand-text)'
                    : 'text-(--color-text) hover:bg-(--color-surface-muted)',
                )}
              >
                <span>All documents ({readyDocs.length})</span>
                {allSelected ? <CheckIcon className="h-3.5 w-3.5 shrink-0" /> : null}
              </button>
              <div className="my-1 border-t border-(--color-border)/60" />
              {filteredDocs.length === 0 ? (
                <p className="px-2.5 py-2 text-[length:var(--text-micro)] text-(--color-text-muted)">
                  No matching documents.
                </p>
              ) : (
                filteredDocs.map((doc) => {
                  const active = selectedIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => toggleDoc(doc.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-(--radius-md) px-2.5 py-1.5 text-left text-[length:var(--text-small)] transition-colors cursor-pointer',
                        active
                          ? 'bg-(--color-brand-soft) font-medium text-(--color-brand-text)'
                          : 'text-(--color-text) hover:bg-(--color-surface-muted)',
                      )}
                      title={doc.title}
                    >
                      <span className="truncate">{doc.title}</span>
                      {active ? <CheckIcon className="h-3.5 w-3.5 shrink-0" /> : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : null}
      </div>
    </UiLock>
  );
}
