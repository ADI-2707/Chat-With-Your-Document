import type { DocumentListItem } from '@lens/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentRow } from '@/components/library/DocumentRow';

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

  it('renders Ask and Summarize links pointing to scoped chat when currentVersion is ready', () => {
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

    const askLink = screen.getByRole('link', { name: 'Ask' });
    expect(askLink).toHaveAttribute('href', `/chat?docId=${DOC_ID}`);

    const summarizeLink = screen.getByRole('link', { name: 'Summarize' });
    expect(summarizeLink).toHaveAttribute(
      'href',
      `/chat?docId=${DOC_ID}&prompt=Summarize%20this%20document`,
    );
  });

  it('hides Ask and Summarize links when document is still processing without a ready version', () => {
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

    expect(screen.queryByRole('link', { name: 'Ask' })).not.toBeInTheDocument();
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

  it('shows file type chip without Ready badge, stacks cleanly on mobile, and omits Outline button', () => {
    const { container } = render(
      <DocumentRow
        doc={makeDoc()}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={false}
        busyRetry={false}
      />,
    );

    const typeChip = screen.getByText('PDF');
    const versionText = screen.getByText('v1');
    expect(typeChip).toBeInTheDocument();
    expect(typeChip.className).toContain('shrink-0');
    expect(versionText.className).toContain('shrink-0');
    expect(typeChip.parentElement?.className).not.toContain('flex-wrap');
    expect(screen.queryByText('Ready')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Outline' })).not.toBeInTheDocument();
    expect(container.querySelector('.flex-col.sm\\:flex-row')).not.toBeNull();
  });

  it('locks row actions via UiLock when delete, retry, or rename is in progress', () => {
    const { container, rerender } = render(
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

    rerender(
      <DocumentRow
        doc={makeDoc()}
        onRename={vi.fn()}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        busyDelete={false}
        busyRetry={false}
        busyRename={true}
      />,
    );

    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});
