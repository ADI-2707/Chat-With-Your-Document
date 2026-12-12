'use client';

import type { CitationDto, DocumentListItem, MessageDto, UnverifiedSentence } from '@lens/shared';
import { useState, type RefObject } from 'react';
import { Card } from '@/components/ui/Card';
import { CheckIcon, CopyIcon, SparklesIcon } from '@/components/ui/icons';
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
  const readyDocs = documents.filter((d) => d.currentVersion?.status === 'ready');
  if (readyDocs.length === 0) {
    return null;
  }

  const allSelected = selectedIds.length === 0;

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
              onClick={() => {
                if (active) {
                  onChange(selectedIds.filter((id) => id !== doc.id));
                } else {
                  onChange([...selectedIds, doc.id].slice(0, 20));
                }
              }}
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
