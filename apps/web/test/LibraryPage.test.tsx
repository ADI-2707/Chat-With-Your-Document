import type { PaginatedDocuments } from '@lens/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LibraryPage from '@/app/(app)/library/page';

const mockListPage =
  vi.fn<(params?: { cursor?: string | null; limit?: number }) => Promise<PaginatedDocuments>>();
const mockUpload = vi.fn();

let intersectionCallback: IntersectionObserverCallback | null = null;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = '';
  readonly scrollMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];

  constructor(callback: IntersectionObserverCallback) {
    intersectionCallback = callback;
  }

  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn(() => []);
}

vi.mock('@/components/ui/Toast', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    documentsApi: {
      ...actual.documentsApi,
      listPage: (params?: { cursor?: string | null; limit?: number }) => mockListPage(params),
      upload: (...args: unknown[]) => mockUpload(...args),
    },
  };
});

function makeDoc(id: string, title: string) {
  return {
    id,
    title,
    updatedAt: '2026-12-12T00:00:00.000Z',
    processingVersion: null,
    currentVersion: {
      id: `ver-${id}`,
      versionNo: 1,
      originalName: `${title}.pdf`,
      mimeType: 'application/pdf',
      byteSize: 1024,
      status: 'ready' as const,
      pageCount: 2,
      errorCode: null,
      warnings: [],
      createdAt: '2026-12-12T00:00:00.000Z',
      readyAt: '2026-12-12T00:00:00.000Z',
    },
  };
}

function renderLibrary() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LibraryPage />
    </QueryClientProvider>,
  );
}

describe('LibraryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    intersectionCallback = null;
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  });

  it('paginates documents with infinite scroll and shows Skeleton while loading next page', async () => {
    let resolvePage2!: (val: PaginatedDocuments) => void;
    mockListPage.mockImplementation(async (params) => {
      if (!params?.cursor) {
        return {
          items: [makeDoc('11111111-1111-4111-8111-111111111111', 'Policy One')],
          nextCursor: 'docs-cursor-2',
        };
      }
      return new Promise((resolve) => {
        resolvePage2 = resolve;
      });
    });

    renderLibrary();

    expect(await screen.findByRole('heading', { name: 'Policy One' })).toBeInTheDocument();
    expect(screen.getByTestId('library-docs-sentinel')).toBeInTheDocument();

    act(() => {
      intersectionCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    await waitFor(() => {
      expect(mockListPage).toHaveBeenCalledWith({
        limit: 15,
        cursor: 'docs-cursor-2',
      });
    });
    expect(screen.getByTestId('library-docs-loading-more')).toBeInTheDocument();

    act(() => {
      resolvePage2({
        items: [makeDoc('22222222-2222-4222-8222-222222222222', 'Policy Two')],
        nextCursor: null,
      });
    });

    expect(await screen.findByRole('heading', { name: 'Policy Two' })).toBeInTheDocument();
    expect(screen.queryByTestId('library-docs-sentinel')).not.toBeInTheDocument();
  });

  it('locks UploadDropzone with UiLock while uploading a file', async () => {
    mockListPage.mockResolvedValue({ items: [], nextCursor: null });
    let resolveUpload!: (val: unknown) => void;
    mockUpload.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        }),
    );

    const { container } = renderLibrary();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['hello'], 'notes.md', { type: 'text/markdown' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    });
    expect(screen.getByText(/Uploading/)).toBeInTheDocument();

    resolveUpload({
      needsDecision: false,
      documentId: '11111111-1111-4111-8111-111111111111',
      versionId: '22222222-2222-4222-8222-222222222222',
      status: 'queued',
    });

    await waitFor(() => {
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    });
  });
});
