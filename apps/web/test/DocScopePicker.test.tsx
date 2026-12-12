import type { DocumentListItem } from '@lens/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DocScopePicker } from '@/components/chat/MessageList';

function makeDocs(count: number): DocumentListItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      id: `doc-${n}`,
      title: `Document ${n}`,
      updatedAt: '2026-12-11T10:00:00.000Z',
      processingVersion: null,
      currentVersion: {
        id: `ver-${n}`,
        versionNo: 1,
        originalName: `doc-${n}.pdf`,
        mimeType: 'application/pdf',
        byteSize: 1024,
        status: 'ready',
        pageCount: 2,
        errorCode: null,
        warnings: [],
        createdAt: '2026-12-11T09:59:00.000Z',
        readyAt: '2026-12-11T10:00:00.000Z',
      },
    };
  });
}

function StatefulPicker({ count }: { count: number }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  return (
    <DocScopePicker
      documents={makeDocs(count)}
      selectedIds={selectedIds}
      onChange={setSelectedIds}
    />
  );
}

describe('DocScopePicker', () => {
  it('renders inline pills when 5 or fewer ready documents exist', () => {
    render(<StatefulPicker count={5} />);

    expect(screen.getByRole('button', { name: 'All documents' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Document 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Document 5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All documents \(/ })).not.toBeInTheDocument();
  });

  it('switches to searchable popover when more than 5 ready documents exist', () => {
    render(<StatefulPicker count={7} />);

    const trigger = screen.getByRole('button', { name: /All documents \(7\)/ });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Filter document scope' })).toBeInTheDocument();

    const search = screen.getByLabelText('Search documents');
    fireEvent.change(search, { target: { value: 'Document 6' } });

    expect(screen.getByRole('option', { name: 'Document 6' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Document 2' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: 'Document 6' }));
    expect(screen.getByRole('button', { name: /Document 6/ })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'Document 7' } });
    fireEvent.click(screen.getByRole('option', { name: 'Document 7' }));
    expect(screen.getByRole('button', { name: /2 documents selected/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Document 6 from scope' }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Filter document scope' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: /All documents \(7\)/ })).toBeInTheDocument();
  });
});
