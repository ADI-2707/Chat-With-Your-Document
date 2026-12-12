import type { DocumentDetail, DocumentListItem } from '@lens/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentRow } from '@/components/library/DocumentRow';

const mockDocumentsGet = vi.fn<(id: string) => Promise<DocumentDetail>>();

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    documentsApi: {
      ...actual.documentsApi,
      get: (id: string) => mockDocumentsGet(id),
    },
  };
});

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const VER_ID = '22222222-2222-4222-8222-222222222222';

function makeDoc(overrides: Partial<DocumentListItem> = {}): DocumentListItem {
  return {
    id: DOC_ID,
    title: 'Security Policy',
    updatedAt: '2026-12-11T10:00:00.000Z',
    processingVersion: null,
    currentVersion: {
      id: VER_ID,
      versionNo: 1,
      originalName: 'policy.pdf',
      mimeType: 'application/pdf',
      byteSize: 4096,
      status: 'ready',
      pageCount: 5,
      errorCode: null,
      warnings: [],
      createdAt: '2026-12-11T09:59:00.000Z',
      readyAt: '2026-12-11T10:00:00.000Z',
    },
    ...overrides,
  };
}

describe('DocumentRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Summarize link pointing to scoped chat when currentVersion is ready', () => {
    render(
      <DocumentRow
        doc={makeDoc()}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={false}
        busyRetry={false}
      />,
    );

    const summarizeLink = screen.getByRole('link', { name: 'Summarize' });
    expect(summarizeLink).toHaveAttribute(
      'href',
      `/chat?docId=${DOC_ID}&prompt=Summarize%20this%20document`,
    );
  });

  it('hides Summarize link when document is still processing without a ready version', () => {
    const queuedDoc = makeDoc({
      currentVersion: null,
      processingVersion: {
        id: VER_ID,
        versionNo: 1,
        originalName: 'policy.pdf',
        mimeType: 'application/pdf',
        byteSize: 4096,
        status: 'queued',
        pageCount: null,
        errorCode: null,
        warnings: [],
        createdAt: '2026-12-11T09:59:00.000Z',
        readyAt: null,
      },
    });

    render(
      <DocumentRow
        doc={queuedDoc}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={false}
        busyRetry={false}
      />,
    );

    expect(screen.queryByRole('link', { name: 'Summarize' })).not.toBeInTheDocument();
  });

  it('invokes retry, rename, and delete callbacks', () => {
    const onRename = vi.fn();
    const onRetry = vi.fn();
    const onDelete = vi.fn();
    const failedDoc = makeDoc({
      currentVersion: {
        id: VER_ID,
        versionNo: 1,
        originalName: 'policy.pdf',
        mimeType: 'application/pdf',
        byteSize: 4096,
        status: 'failed',
        pageCount: null,
        errorCode: 'PARSE_FAILED',
        warnings: [],
        createdAt: '2026-12-11T09:59:00.000Z',
        readyAt: null,
      },
    });

    render(
      <DocumentRow
        doc={failedDoc}
        onRename={onRename}
        onRetry={onRetry}
        onDelete={onDelete}
        busyDelete={false}
        busyRetry={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledWith(DOC_ID, VER_ID);

    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const input = screen.getByLabelText('Document title');
    fireEvent.change(input, { target: { value: 'Updated Policy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRename).toHaveBeenCalledWith(DOC_ID, 'Updated Policy');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    expect(onDelete).toHaveBeenCalledWith(DOC_ID);
  });

  it('loads and displays document outline sections with chat prompt links', async () => {
    const doc = makeDoc();
    mockDocumentsGet.mockResolvedValue({
      id: DOC_ID,
      title: doc.title,
      currentVersionId: VER_ID,
      outline: [
        { level: 1, text: 'Access Controls', page: 2 },
        { level: 2, text: 'Password Policy', page: 3 },
      ],
      versions: doc.currentVersion ? [doc.currentVersion] : [],
      createdAt: '2026-12-11T09:59:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
    });

    render(
      <DocumentRow
        doc={doc}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={false}
        busyRetry={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Outline' }));

    const sectionLink = await screen.findByRole('link', { name: /Password Policy/ });
    expect(sectionLink).toHaveAttribute(
      'href',
      `/chat?docId=${DOC_ID}&prompt=${encodeURIComponent('What does "Password Policy" say?')}`,
    );
    expect(mockDocumentsGet).toHaveBeenCalledWith(DOC_ID);
  });

  it('locks row actions via UiLock when delete or retry is in progress', () => {
    const { container } = render(
      <DocumentRow
        doc={makeDoc()}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={true}
        busyRetry={false}
      />,
    );

    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});
