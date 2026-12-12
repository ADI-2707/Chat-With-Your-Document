import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast, Toaster } from '@/components/ui/Toast';

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toast.clear();
  });

  afterEach(() => {
    toast.clear();
    vi.useRealTimers();
  });

  it('renders a green success toast with enter animation and exits downward on auto-dismiss', () => {
    render(<Toaster />);

    act(() => {
      toast.success('Document uploaded.');
    });

    const node = screen.getByRole('status');
    expect(node).toHaveTextContent('Document uploaded.');
    expect(node).toHaveClass('toast-enter');
    expect(node).toHaveClass('text-(--color-success)');

    act(() => {
      vi.advanceTimersByTime(3600);
    });
    expect(node).toHaveClass('toast-exit');

    act(() => {
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders a red error toast and exits when dismissed manually', () => {
    render(<Toaster />);

    act(() => {
      toast.error('Upload failed.');
    });

    const node = screen.getByRole('alert');
    expect(node).toHaveTextContent('Upload failed.');
    expect(node).toHaveClass('toast-enter');
    expect(node).toHaveClass('text-(--color-danger)');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(node).toHaveClass('toast-exit');

    act(() => {
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
