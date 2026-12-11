import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NotFoundCard } from '@/components/chat/NotFoundCard';

describe('NotFoundCard', () => {
  it('omits closest passages toggle when no passages are supplied', () => {
    render(<NotFoundCard message="I couldn't find this in your documents." />);
    expect(screen.getByText("I couldn't find this in your documents.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /closest passages/i })).not.toBeInTheDocument();
  });

  it('toggles closest passages visibility and links to exact PDF pages', () => {
    render(
      <NotFoundCard
        message="I couldn't find this in your documents."
        closestPassages={[
          {
            documentId: '11111111-1111-4111-8111-111111111111',
            documentTitle: 'Employee Handbook',
            versionId: '22222222-2222-4222-8222-222222222222',
            versionNo: 1,
            pageFrom: 2,
            pageTo: 2,
            snippet: 'Full-time staff receive 24 days of annual leave.',
            score: 0.12,
          },
        ]}
      />,
    );

    const toggle = screen.getByRole('button', { name: 'Closest passages (1)' });
    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Hide closest passages' })).toBeInTheDocument();
    expect(
      screen.getByText('Full-time staff receive 24 days of annual leave.'),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Open/i });
    expect(link).toHaveAttribute(
      'href',
      '/api/documents/11111111-1111-4111-8111-111111111111/versions/22222222-2222-4222-8222-222222222222/file#page=2',
    );
  });
});
