import type { DocumentDetail, DocumentListItem, PaginatedMessages } from '@lens/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const VER_ID = '22222222-2222-4222-8222-222222222222';
const CONV_ID = '33333333-3333-4333-8333-333333333333';
const MSG_ID = '44444444-4444-4444-8444-444444444444';
const CIT_ID = '55555555-5555-4555-8555-555555555555';

const mockPush = vi.fn();
const mockDocumentsList = vi.fn<() => Promise<DocumentListItem[]>>();
const mockDocumentsGet = vi.fn<(id: string) => Promise<DocumentDetail>>();
const mockConversationsCreate = vi.fn<() => Promise<{ id: string }>>();
const mockConversationsGet = vi.fn();
const mockConversationsListMessages =
  vi.fn<
    (id: string, params?: { before?: string | null; limit?: number }) => Promise<PaginatedMessages>
  >();
const mockConversationsRemove = vi.fn<(id: string) => Promise<void>>();
const mockStreamChatQuestion = vi.fn();

let chatIntersectionCallback: IntersectionObserverCallback | null = null;

class ChatMockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = '';
  readonly scrollMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];

  constructor(callback: IntersectionObserverCallback) {
    chatIntersectionCallback = callback;
  }

  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn(() => []);
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    documentsApi: {
      list: () => mockDocumentsList(),
      get: (id: string) => mockDocumentsGet(id),
    },
    conversationsApi: {
      create: () => mockConversationsCreate(),
      get: (id: string) => mockConversationsGet(id),
      listMessages: (id: string, params?: { before?: string | null; limit?: number }) =>
        mockConversationsListMessages(id, params),
      remove: (id: string) => mockConversationsRemove(id),
    },
  };
});

vi.mock('@/lib/sse', () => ({
  streamChatQuestion: (params: unknown) => mockStreamChatQuestion(params),
}));

const sampleDoc: DocumentListItem = {
  id: DOC_ID,
  title: 'Take-Home Brief',
  updatedAt: '2026-12-11T10:00:00.000Z',
  processingVersion: null,
  currentVersion: {
    id: VER_ID,
    versionNo: 1,
    originalName: 'brief.pdf',
    mimeType: 'application/pdf',
    byteSize: 2048,
    status: 'ready',
    pageCount: 2,
    errorCode: null,
    warnings: [],
    createdAt: '2026-12-11T09:59:00.000Z',
    readyAt: '2026-12-11T10:00:00.000Z',
  },
};

const sampleDetail: DocumentDetail = {
  id: DOC_ID,
  title: 'Take-Home Brief',
  currentVersionId: VER_ID,
  outline: [{ level: 2, text: 'The problem', page: 1 }],
  versions: sampleDoc.currentVersion ? [sampleDoc.currentVersion] : [],
  createdAt: '2026-12-11T09:59:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
};

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('ChatWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatIntersectionCallback = null;
    vi.stubGlobal('IntersectionObserver', ChatMockIntersectionObserver);
    mockDocumentsList.mockResolvedValue([sampleDoc]);
    mockDocumentsGet.mockResolvedValue(sampleDetail);
    mockConversationsCreate.mockResolvedValue({ id: CONV_ID });
    mockConversationsRemove.mockResolvedValue(undefined);
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Summarize this document',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [],
    });
  });

  it('shows Summarize this document starter chip and streams cited summary on click', async () => {
    mockStreamChatQuestion.mockImplementation(async (params) => {
      params.onSources?.([
        {
          marker: 1,
          documentId: DOC_ID,
          title: 'Take-Home Brief',
          versionNo: 1,
          pageFrom: 1,
          pageTo: 1,
          snippet: 'Build an app where users ask questions in plain language.',
        },
      ]);
      params.onToken?.({ t: 'Overview of the brief [S1].' });
      params.onFinal?.({
        messageId: MSG_ID,
        kind: 'answer',
        content: 'Overview of the brief [S1].',
        citations: [
          {
            id: CIT_ID,
            marker: 1,
            documentId: DOC_ID,
            versionId: VER_ID,
            chunkId: null,
            documentTitle: 'Take-Home Brief',
            versionNo: 1,
            pageFrom: 1,
            pageTo: 1,
            snippet: 'Build an app where users ask questions in plain language.',
          },
        ],
        unverifiedSentences: [],
      });
    });

    renderWithQuery(<ChatWorkspace />);

    const summarizeChip = await screen.findByRole('button', { name: 'Summarize this document' });
    expect(
      await screen.findByRole('button', { name: 'What are the key takeaways?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'List important dates, numbers, or deadlines' }),
    ).toBeInTheDocument();

    fireEvent.click(summarizeChip);

    await waitFor(() => {
      expect(mockStreamChatQuestion).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: CONV_ID,
          content: 'Summarize this document',
        }),
      );
    });

    expect(await screen.findByText(/Overview of the brief/)).toBeInTheDocument();
    expect(mockPush).toHaveBeenCalledWith(`/chat/${CONV_ID}`);
  });

  it('preserves closestPassages after conversation refetch and supports query auto-trigger', async () => {
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Summarize this document',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [
        {
          id: MSG_ID,
          role: 'assistant',
          kind: 'not_found',
          content: "I couldn't find this in your documents.",
          scopeDocumentIds: [DOC_ID],
          citations: [],
          createdAt: '2026-12-11T10:01:00.000Z',
        },
      ],
    });

    mockStreamChatQuestion.mockImplementation(async (params) => {
      params.onFinal?.({
        messageId: MSG_ID,
        kind: 'not_found',
        content: "I couldn't find this in your documents.",
        citations: [],
        unverifiedSentences: [],
        closestPassages: [
          {
            documentId: DOC_ID,
            documentTitle: 'Take-Home Brief',
            versionId: VER_ID,
            versionNo: 1,
            pageFrom: 1,
            pageTo: 1,
            snippet: 'Preserved excerpt across refetch.',
            score: 0.08,
          },
        ],
        reason: 'weak_evidence',
      });
    });

    renderWithQuery(
      <ChatWorkspace initialDocId={DOC_ID} initialPrompt="Summarize this document" />,
    );

    await waitFor(() => {
      expect(mockStreamChatQuestion).toHaveBeenCalledWith(
        expect.objectContaining({
          documentIds: [DOC_ID],
          content: 'Summarize this document',
        }),
      );
    });

    const toggle = await screen.findByRole('button', { name: 'Closest passages (1)' });
    fireEvent.click(toggle);
    expect(screen.getByText('Preserved excerpt across refetch.')).toBeInTheDocument();
  });

  it('shows Summarize my documents when multiple ready documents exist without single-doc scope', async () => {
    mockDocumentsList.mockResolvedValue([
      sampleDoc,
      {
        ...sampleDoc,
        id: '66666666-6666-4666-8666-666666666666',
        title: 'Security Addendum',
      },
    ]);

    renderWithQuery(<ChatWorkspace />);

    expect(
      await screen.findByRole('button', { name: 'Summarize my documents' }),
    ).toBeInTheDocument();
  });

  it('renders existing conversation messages even when zero ready documents remain', async () => {
    mockDocumentsList.mockResolvedValue([]);
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Summarize this document',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [
        {
          id: MSG_ID,
          role: 'assistant',
          kind: 'redacted',
          content: 'This answer used a document that has since been deleted.',
          scopeDocumentIds: [DOC_ID],
          citations: [],
          createdAt: '2026-12-11T10:01:00.000Z',
        },
      ],
    });

    renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    expect(
      await screen.findByText('This answer used a document that has since been deleted.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('hydrates persisted unverifiedSentences and closestPassages on conversation reload', async () => {
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Reloaded conversation',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [
        {
          id: MSG_ID,
          role: 'assistant',
          kind: 'answer',
          content: 'Employees receive 99 days [S1].',
          scopeDocumentIds: [DOC_ID],
          citations: [
            {
              id: CIT_ID,
              marker: 1,
              documentId: DOC_ID,
              versionId: VER_ID,
              chunkId: null,
              documentTitle: 'Take-Home Brief',
              versionNo: 1,
              pageFrom: 1,
              pageTo: 1,
              snippet: 'Employees receive 24 days.',
            },
          ],
          unverifiedSentences: [
            {
              sentenceIndex: 0,
              text: 'Employees receive 99 days [S1].',
              unverifiedNumbers: ['99'],
            },
          ],
          closestPassages: [],
          createdAt: '2026-12-11T10:01:00.000Z',
        },
        {
          id: '77777777-7777-4777-8777-777777777777',
          role: 'assistant',
          kind: 'not_found',
          content: "I couldn't find this in your documents.",
          scopeDocumentIds: [DOC_ID],
          citations: [],
          unverifiedSentences: [],
          closestPassages: [
            {
              documentId: DOC_ID,
              documentTitle: 'Take-Home Brief',
              versionId: VER_ID,
              versionNo: 1,
              pageFrom: 2,
              pageTo: 2,
              snippet: 'Persisted closest passage from Postgres.',
              score: 0.11,
            },
          ],
          createdAt: '2026-12-11T10:02:00.000Z',
        },
      ],
    });

    renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    const flaggedNum = await screen.findByText('99');
    expect(flaggedNum).toHaveAttribute('title', "This number wasn't found in the cited source");

    const toggle = await screen.findByRole('button', { name: 'Closest passages (1)' });
    fireEvent.click(toggle);
    expect(screen.getByText('Persisted closest passage from Postgres.')).toBeInTheDocument();
  });

  it('deletes the active conversation and navigates back to /chat', async () => {
    renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    const deleteTrigger = await screen.findByRole('button', { name: 'Delete chat' });
    expect(deleteTrigger.className).toContain('hover:bg-(--color-danger-soft)');
    expect(deleteTrigger.className).toContain('hover:text-(--color-danger)');
    fireEvent.click(deleteTrigger);

    const confirmBtn = await screen.findByRole('button', { name: 'Delete conversation' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockConversationsRemove).toHaveBeenCalledWith(CONV_ID);
      expect(mockPush).toHaveBeenCalledWith('/chat');
    });
  });

  it('restores document scope from the latest message when loading an existing conversation', async () => {
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Scoped conversation',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [
        {
          id: MSG_ID,
          role: 'assistant',
          kind: 'answer',
          content: 'Scoped answer [S1].',
          scopeDocumentIds: [DOC_ID],
          citations: [],
          createdAt: '2026-12-11T10:01:00.000Z',
        },
      ],
    });
    mockStreamChatQuestion.mockResolvedValue(undefined);

    renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    const scopedButton = await screen.findByRole('button', { name: 'Take-Home Brief' });
    await waitFor(() => {
      expect(scopedButton.className).toContain('bg-(--color-brand-soft)');
    });

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Follow up question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => {
      expect(mockStreamChatQuestion).toHaveBeenCalledWith(
        expect.objectContaining({
          documentIds: [DOC_ID],
          content: 'Follow up question',
        }),
      );
    });
  });

  it('uses blue-orange gradient Ask button, auto-scrolls to latest question, and locks scope during streaming', async () => {
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');
    let resolveStream!: () => void;
    mockStreamChatQuestion.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveStream = resolve;
        }),
    );

    const { container } = renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    const askButton = await screen.findByRole('button', { name: 'Ask' });
    expect(askButton.className).toContain('--gradient-vl-blue-orange');
    expect(screen.getByRole('link', { name: /Upload/ })).toHaveAttribute('href', '/library');

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Where is the leave policy?' } });
    fireEvent.click(askButton);

    const questionEl = await screen.findByText('Where is the leave policy?');
    const latestQuestionContainer = questionEl.closest('[data-latest-question="true"]');
    expect(latestQuestionContainer).not.toBeNull();

    await waitFor(() => {
      expect(scrollSpy).toHaveBeenCalled();
    });

    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();

    resolveStream();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Ask' })).toBeInTheDocument();
    });
    scrollSpy.mockRestore();
  });

  it('slides SourcesPanel open and closed smoothly on toggle', async () => {
    const { container } = renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    const aside = container.querySelector('aside[aria-label="Cited sources"]') as HTMLElement;
    expect(aside).toHaveAttribute('aria-hidden', 'true');
    expect(aside.className).toContain('xl:w-0');
    expect(aside.className).toContain('translate-x-full');

    fireEvent.click(await screen.findByRole('button', { name: /Show sources/ }));

    expect(aside).toHaveAttribute('aria-hidden', 'false');
    expect(aside.className).toContain('xl:w-(--sources-panel-width)');
    expect(aside.className).toContain('translate-x-0');

    const closeBtn = screen.getByRole('button', { name: 'Close sources' });
    expect(closeBtn.className).toContain('hover:text-(--color-danger)');
    closeBtn.focus();
    fireEvent.click(closeBtn);

    expect(aside).toHaveAttribute('aria-hidden', 'true');
    expect(aside.className).toContain('xl:w-0');
    expect(aside.className).toContain('translate-x-full');
    expect(aside.contains(document.activeElement)).toBe(false);
  });

  it('loads older messages via infinite scroll sentinel with Skeleton placeholder', async () => {
    let resolveOlder!: (val: PaginatedMessages) => void;
    mockConversationsGet.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        title: 'Long chat',
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      messages: [
        {
          id: MSG_ID,
          role: 'user',
          kind: null,
          content: 'Latest question',
          scopeDocumentIds: null,
          citations: [],
          createdAt: '2026-12-11T10:05:00.000Z',
        },
      ],
      nextCursor: 'older-cursor-1',
    });
    mockConversationsListMessages.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOlder = resolve;
        }),
    );

    renderWithQuery(<ChatWorkspace conversationId={CONV_ID} />);

    expect(await screen.findByText('Latest question')).toBeInTheDocument();
    expect(screen.getByTestId('chat-older-messages-sentinel')).toBeInTheDocument();

    act(() => {
      chatIntersectionCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    await waitFor(() => {
      expect(mockConversationsListMessages).toHaveBeenCalledWith(CONV_ID, {
        limit: 30,
        before: 'older-cursor-1',
      });
    });
    expect(screen.getByTestId('chat-older-messages-loading')).toBeInTheDocument();

    act(() => {
      resolveOlder({
        items: [
          {
            id: '88888888-8888-4888-8888-888888888888',
            role: 'user',
            kind: null,
            content: 'Earlier question',
            scopeDocumentIds: null,
            citations: [],
            createdAt: '2026-12-11T10:01:00.000Z',
          },
        ],
        nextCursor: null,
      });
    });

    expect(await screen.findByText('Earlier question')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-older-messages-sentinel')).not.toBeInTheDocument();
  });
});
