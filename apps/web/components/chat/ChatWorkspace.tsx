'use client';

import type { CitationDto } from '@lens/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/components/ui/Toast';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ArrowDownIcon,
  DocumentIcon,
  SourcesIcon,
  SparklesIcon,
  UploadIcon,
} from '@/components/ui/icons';
import { InfiniteScrollSentinel } from '@/components/ui/InfiniteScrollSentinel';
import { Skeleton } from '@/components/ui/Skeleton';
import { UiLock } from '@/components/ui/UiLock';
import { ApiError, conversationsApi, documentsApi } from '@/lib/api';
import {
  TopbarActionsPortal,
  TopbarTitlePortal,
  useTopbarSlot,
} from '@/components/layout/TopbarSlotContext';
import { streamChatQuestion } from '@/lib/sse';
import { Composer } from './Composer';
import { DocScopePicker, MessageList, type ChatMessageItem } from './MessageList';
import { SourcesPanel } from './SourcesPanel';

export function ChatWorkspace({
  conversationId,
  initialDocId,
  initialPrompt,
}: {
  conversationId?: string;
  initialDocId?: string;
  initialPrompt?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const topbarSlot = useTopbarSlot();

  const [question, setQuestion] = useState('');
  const [scopeIds, setScopeIds] = useState<string[]>(() => (initialDocId ? [initialDocId] : []));
  const [localMessages, setLocalMessages] = useState<ChatMessageItem[]>([]);
  const [streamingContent, setStreamingContent] = useState<string | null>(null);
  const [streamingCitations, setStreamingCitations] = useState<CitationDto[]>([]);
  const [statusStage, setStatusStage] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const [panelOpen, setPanelOpen] = useState(false);
  const [activeCitations, setActiveCitations] = useState<CitationDto[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<number | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [deletedConversationId, setDeletedConversationId] = useState<string | null>(null);
  const [showJumpButton, setShowJumpButton] = useState(false);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const autoSubmittedRef = useRef(false);
  const hydratedScopeForConvRef = useRef<string | null>(null);
  const hydratedCursorForConvRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const latestQuestionRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const shouldScrollToQuestionRef = useRef(false);
  const lastScrolledQuestionIdRef = useRef<string | null>(null);

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: documentsApi.list,
  });

  const convQuery = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => conversationsApi.get(conversationId as string, { limit: 30 }),
    enabled: Boolean(conversationId) && conversationId !== deletedConversationId,
  });

  useEffect(() => {
    if (convQuery.data?.messages) {
      if (conversationId && hydratedCursorForConvRef.current !== conversationId) {
        hydratedCursorForConvRef.current = conversationId;
        setOlderCursor(convQuery.data.nextCursor ?? null);
      }
      setLocalMessages((prev) => {
        const extrasById = new Map(
          prev.map((m) => [
            m.id,
            {
              closestPassages: m.closestPassages,
              unverifiedSentences: m.unverifiedSentences,
            },
          ]),
        );
        const latestIds = new Set(convQuery.data.messages.map((m) => m.id));
        const olderKept = prev.filter((m) => !m.id.startsWith('temp-') && !latestIds.has(m.id));
        const hydratedLatest = convQuery.data.messages.map((m) => {
          const extra = extrasById.get(m.id);
          return {
            ...m,
            closestPassages:
              m.closestPassages && m.closestPassages.length > 0
                ? m.closestPassages
                : extra?.closestPassages,
            unverifiedSentences:
              m.unverifiedSentences && m.unverifiedSentences.length > 0
                ? m.unverifiedSentences
                : extra?.unverifiedSentences,
          };
        });
        return [...olderKept, ...hydratedLatest];
      });
      const lastWithCitations = [...convQuery.data.messages]
        .reverse()
        .find((m) => m.citations.length > 0);
      if (lastWithCitations) {
        setActiveCitations(lastWithCitations.citations);
      }
    }
  }, [convQuery.data, conversationId]);

  useEffect(() => {
    if (
      !conversationId ||
      initialDocId ||
      !convQuery.data?.messages ||
      !docsQuery.data ||
      hydratedScopeForConvRef.current === conversationId
    ) {
      return;
    }
    hydratedScopeForConvRef.current = conversationId;
    const lastMsg = convQuery.data.messages[convQuery.data.messages.length - 1];
    if (!lastMsg) {
      return;
    }
    const readyIds = new Set(
      docsQuery.data.filter((d) => d.currentVersion?.status === 'ready').map((d) => d.id),
    );
    setScopeIds((lastMsg.scopeDocumentIds ?? []).filter((id) => readyIds.has(id)));
  }, [conversationId, initialDocId, convQuery.data, docsQuery.data]);

  const readyDocs = (docsQuery.data ?? []).filter((d) => d.currentVersion?.status === 'ready');
  const isSingleDocScope = readyDocs.length === 1 || scopeIds.length === 1;
  const suggestedPrompts = isSingleDocScope
    ? [
        'Summarize this document',
        'What are the key takeaways?',
        'List important dates, numbers, or deadlines',
      ]
    : [
        'Summarize my documents',
        'What are the key takeaways?',
        'Compare the main points across documents',
      ];

  const latestUserMessageId = (() => {
    for (let i = localMessages.length - 1; i >= 0; i--) {
      const msg = localMessages[i];
      if (msg?.role === 'user') {
        return msg.id;
      }
    }
    return null;
  })();

  useEffect(() => {
    if (
      shouldScrollToQuestionRef.current &&
      latestUserMessageId &&
      latestUserMessageId !== lastScrolledQuestionIdRef.current &&
      latestQuestionRef.current
    ) {
      shouldScrollToQuestionRef.current = false;
      lastScrolledQuestionIdRef.current = latestUserMessageId;
      latestQuestionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [latestUserMessageId, localMessages.length]);

  useEffect(() => {
    if (isStreaming && isNearBottomRef.current && bottomAnchorRef.current) {
      bottomAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [streamingContent, statusStage, isStreaming]);

  useEffect(() => {
    if (
      autoSubmittedRef.current ||
      conversationId ||
      !initialPrompt ||
      readyDocs.length === 0 ||
      isStreaming
    ) {
      return;
    }
    const targetScope =
      initialDocId && readyDocs.some((doc) => doc.id === initialDocId) ? [initialDocId] : scopeIds;
    autoSubmittedRef.current = true;
    void submitQuestion(initialPrompt, targetScope);
  }, [conversationId, initialDocId, initialPrompt, readyDocs, isStreaming, scopeIds]);

  function handleMessagesScroll() {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setShowJumpButton(!nearBottom && localMessages.length > 0);
  }

  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || !olderCursor || loadingOlder) {
      return;
    }
    setLoadingOlder(true);
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    try {
      const page = await conversationsApi.listMessages(conversationId, {
        limit: 30,
        before: olderCursor,
      });
      setLocalMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const olderUnique = page.items.filter((m) => !existingIds.has(m.id));
        return [...olderUnique, ...prev];
      });
      setOlderCursor(page.nextCursor);
      if (container) {
        window.requestAnimationFrame(() => {
          const nextHeight = container.scrollHeight;
          container.scrollTop += nextHeight - prevScrollHeight;
        });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load earlier messages.');
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, olderCursor, loadingOlder]);

  async function submitQuestion(textOverride?: string, scopeOverride?: string[]) {
    const promptText = (textOverride ?? question).trim();
    if (!promptText || isStreaming) {
      return;
    }

    const activeScope = scopeOverride ?? scopeIds;
    setQuestion('');
    setIsStreaming(true);
    setStreamingContent('');
    setStreamingCitations([]);
    setStatusStage('searching');
    isNearBottomRef.current = true;
    setShowJumpButton(false);

    let targetConversationId = conversationId;
    try {
      if (!targetConversationId) {
        const created = await conversationsApi.create();
        targetConversationId = created.id;
      }

      const optimisticUserMsg: ChatMessageItem = {
        id: `temp-${Date.now()}`,
        role: 'user',
        kind: null,
        content: promptText,
        scopeDocumentIds: activeScope.length > 0 ? activeScope : null,
        citations: [],
        createdAt: new Date().toISOString(),
      };
      shouldScrollToQuestionRef.current = true;
      setLocalMessages((prev) => [...prev, optimisticUserMsg]);

      const controller = new AbortController();
      abortRef.current = controller;

      await streamChatQuestion({
        conversationId: targetConversationId,
        content: promptText,
        documentIds: activeScope,
        signal: controller.signal,
        onStatus: (evt) => setStatusStage(evt.stage),
        onSources: (items) => {
          const mapped: CitationDto[] = items.map((s) => ({
            id: `stream-${s.marker}`,
            marker: s.marker,
            documentId: s.documentId,
            versionId: '',
            chunkId: null,
            documentTitle: s.title,
            versionNo: s.versionNo,
            pageFrom: s.pageFrom,
            pageTo: s.pageTo,
            snippet: s.snippet ?? null,
          }));
          setStreamingCitations(mapped);
          setActiveCitations(mapped);
        },
        onToken: (evt) => {
          setStreamingContent((prev) => `${prev ?? ''}${evt.t}`);
        },
        onFinal: (evt) => {
          setStreamingContent(null);
          setStatusStage(null);
          const finalMsg: ChatMessageItem = {
            id: evt.messageId,
            role: 'assistant',
            kind: evt.kind,
            content: evt.content,
            scopeDocumentIds: activeScope.length > 0 ? activeScope : null,
            citations: evt.citations,
            unverifiedSentences: evt.unverifiedSentences,
            closestPassages: evt.closestPassages,
            createdAt: new Date().toISOString(),
          };
          setLocalMessages((prev) => [...prev, finalMsg]);
          if (evt.citations.length > 0) {
            setActiveCitations(evt.citations);
          }
        },
        onError: (evt) => {
          toast.error(evt.message);
        },
      });

      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (targetConversationId) {
        await queryClient.invalidateQueries({ queryKey: ['conversation', targetConversationId] });
      }
      if (!conversationId && targetConversationId) {
        router.push(`/chat/${targetConversationId}`);
      }
    } catch (err) {
      if ((err as { name?: string }).name !== 'AbortError') {
        toast.error(err instanceof ApiError ? err.message : 'Unable to send question.');
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      setStreamingContent(null);
      setStatusStage(null);
    }
  }

  async function handleDeleteConversation() {
    if (!conversationId || deletingConversation) {
      return;
    }
    setDeletingConversation(true);
    try {
      await conversationsApi.remove(conversationId);
      setDeletedConversationId(conversationId);
      setDeleteOpen(false);
      await queryClient.cancelQueries({ queryKey: ['conversation', conversationId] });
      queryClient.removeQueries({ queryKey: ['conversation', conversationId] });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast.success('Conversation deleted.');
      router.push('/chat');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to delete conversation.');
    } finally {
      setDeletingConversation(false);
    }
  }

  const scopeBadgeLabel =
    scopeIds.length === 0
      ? readyDocs.length === 1
        ? '1 doc'
        : `${readyDocs.length} docs`
      : `${scopeIds.length} scoped`;

  const headerTitle = (
    <>
      <h1 className="truncate text-[length:var(--text-h3)] font-semibold text-(--color-text)">
        {convQuery.data?.conversation.title ?? 'New conversation'}
      </h1>
      {readyDocs.length > 0 ? (
        <Badge variant="neutral" className="hidden shrink-0 sm:inline-flex">
          {scopeBadgeLabel}
        </Badge>
      ) : null}
    </>
  );

  const headerActions = (
    <>
      <Link
        href="/library"
        aria-label="Upload doc"
        className="inline-flex h-9 items-center gap-1.5 rounded-(--radius-md) border border-(--color-border) bg-(--color-surface) px-2.5 text-[length:var(--text-small)] font-medium text-(--color-text) transition-colors hover:bg-(--color-surface-muted) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) sm:px-3"
      >
        <UploadIcon />
        <span className="hidden sm:inline">Upload doc</span>
      </Link>
      {conversationId ? (
        <UiLock locked={isStreaming}>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Delete chat"
            disabled={isStreaming}
            onClick={() => setDeleteOpen(true)}
            className="px-2 hover:bg-(--color-danger-soft) hover:text-(--color-danger) sm:px-3"
          >
            <span className="hidden sm:inline">Delete chat</span>
            <span className="sm:hidden">Delete</span>
          </Button>
        </UiLock>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        aria-label={panelOpen ? 'Hide sources' : 'Show sources'}
        onClick={() => setPanelOpen((p) => !p)}
        className="px-2.5 sm:px-3"
      >
        <SourcesIcon />
        <span className="hidden sm:inline">{panelOpen ? 'Hide sources' : 'Show sources'}</span>
        {activeCitations.length > 0 ? (
          <span className="rounded-full bg-(--color-brand-soft) px-1.5 py-0.5 font-mono text-[length:var(--text-micro)] text-(--color-brand-text)">
            {activeCitations.length}
          </span>
        ) : null}
      </Button>
    </>
  );

  return (
    <div className="flex h-full min-h-0">
      <div className="relative flex min-w-0 flex-1 flex-col">
        {topbarSlot ? (
          <>
            <TopbarTitlePortal>{headerTitle}</TopbarTitlePortal>
            <TopbarActionsPortal>{headerActions}</TopbarActionsPortal>
          </>
        ) : (
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--color-border) bg-(--color-surface) px-(--gutter-mobile) py-2.5 sm:px-(--gutter-tablet) lg:px-(--gutter-desktop)">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">{headerTitle}</div>
            <div className="flex shrink-0 items-center gap-2">{headerActions}</div>
          </header>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={handleMessagesScroll}
          className="relative min-h-0 flex-1 overflow-y-auto px-(--gutter-mobile) py-5 sm:px-(--gutter-tablet) sm:py-6 lg:px-(--gutter-desktop)"
        >
          <div className="mx-auto max-w-(--container-max-chat) space-y-6">
            {docsQuery.isLoading || (conversationId && convQuery.isLoading) ? (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <Skeleton className="h-12 w-2/3 sm:w-1/2" />
                </div>
                <Card className="space-y-3 p-5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton lines={4} />
                </Card>
              </div>
            ) : localMessages.length === 0 && streamingContent === null ? (
              readyDocs.length === 0 ? (
                <EmptyState
                  icon={<DocumentIcon />}
                  title="Upload a document to start asking questions"
                  description="Once a document finishes indexing in your library, every answer will cite its exact source."
                  ctaLabel="Open library"
                  ctaHref="/library"
                />
              ) : (
                <Card className="space-y-4 p-5 sm:p-7">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-(--radius-md) bg-[image:var(--gradient-vl-blue-orange)] text-white shadow-(--shadow-card)">
                    <SparklesIcon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-[length:var(--text-h2)] font-semibold text-(--color-text)">
                      Ask anything in your documents
                    </h2>
                    <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
                      Every answer includes clickable source citations, or refuses if the evidence
                      is missing.
                    </p>
                  </div>
                  {suggestedPrompts.length > 0 ? (
                    <UiLock locked={isStreaming}>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {suggestedPrompts.map((prompt) => (
                          <Button
                            key={prompt}
                            variant="secondary"
                            size="sm"
                            onClick={() => void submitQuestion(prompt)}
                            className="h-auto min-h-9 py-1.5 text-left"
                          >
                            {prompt}
                          </Button>
                        ))}
                      </div>
                    </UiLock>
                  ) : null}
                </Card>
              )
            ) : (
              <>
                <InfiniteScrollSentinel
                  hasMore={Boolean(olderCursor) && !convQuery.isLoading}
                  loading={loadingOlder}
                  onLoadMore={() => void loadOlderMessages()}
                  rootRef={scrollContainerRef}
                  testId="chat-older-messages-sentinel"
                  loadingTestId="chat-older-messages-loading"
                  skeleton={
                    <Card className="space-y-3 p-4">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton lines={3} />
                    </Card>
                  }
                />
                <MessageList
                  messages={localMessages}
                  streamingContent={streamingContent}
                  streamingCitations={streamingCitations}
                  statusStage={statusStage}
                  selectedMarker={selectedMarker}
                  latestQuestionRef={latestQuestionRef}
                  onSelectCitation={(cits, marker) => {
                    setActiveCitations(cits);
                    setSelectedMarker(marker);
                    setPanelOpen(true);
                  }}
                />
              </>
            )}
            <div ref={bottomAnchorRef} className="h-1" />
          </div>

          {showJumpButton ? (
            <div className="sticky bottom-3 flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="rounded-(--radius-pill) shadow-(--shadow-float)"
              >
                <ArrowDownIcon />
                <span>Jump to latest</span>
              </Button>
            </div>
          ) : null}
        </div>

        <div className="border-t border-(--color-border) bg-(--color-bg) px-(--gutter-mobile) py-3 sm:px-(--gutter-tablet) sm:py-4 lg:px-(--gutter-desktop)">
          <div className="mx-auto max-w-(--container-max-chat) space-y-2.5">
            <DocScopePicker
              documents={docsQuery.data ?? []}
              selectedIds={scopeIds}
              locked={isStreaming}
              onChange={setScopeIds}
            />
            <Composer
              value={question}
              onChange={setQuestion}
              onSubmit={() => void submitQuestion()}
              onStop={() => abortRef.current?.abort()}
              streaming={isStreaming}
              disabled={readyDocs.length === 0}
            />
          </div>
        </div>
      </div>

      <SourcesPanel
        open={panelOpen}
        citations={activeCitations}
        selectedMarker={selectedMarker}
        onClose={() => setPanelOpen(false)}
      />

      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!deletingConversation) {
            setDeleteOpen(false);
          }
        }}
        title="Delete conversation permanently?"
      >
        <UiLock locked={deletingConversation} showOverlay label="Deleting conversation…">
          <div className="space-y-4">
            <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              Deleting this conversation permanently removes all messages and citations in it. Your
              uploaded documents stay in your library.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={deletingConversation}
                onClick={() => void handleDeleteConversation()}
              >
                Delete conversation
              </Button>
            </div>
          </div>
        </UiLock>
      </Dialog>
    </div>
  );
}
