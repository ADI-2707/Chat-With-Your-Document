import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { UiLock } from '@/components/ui/UiLock';
import { computeUserInitials, UserAvatar } from '@/components/ui/UserAvatar';

describe('UI Primitives', () => {
  it('renders Skeleton with single and multi-line shapes', () => {
    const { container, rerender } = render(<Skeleton variant="circle" className="h-9 w-9" />);
    const circle = container.firstElementChild as HTMLElement;
    expect(circle).toHaveAttribute('aria-hidden', 'true');
    expect(circle.className).toContain('rounded-full');

    rerender(<Skeleton lines={3} />);
    const group = container.firstElementChild as HTMLElement;
    expect(group.children).toHaveLength(3);
    expect((group.children[2] as HTMLElement).className).toContain('w-3/4');
  });

  it('shows and hides Tooltip on hover, focus, Escape, and when disabled', () => {
    const { rerender } = render(
      <Tooltip content="Collapse sidebar" side="right">
        <button type="button">Toggle</button>
      </Tooltip>,
    );

    const btn = screen.getByRole('button', { name: 'Toggle' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(btn.parentElement as HTMLElement);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Collapse sidebar');
    expect(tooltip.parentElement).toBe(document.body);
    expect(tooltip.className).toContain('fixed');

    fireEvent.keyDown(btn.parentElement as HTMLElement, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.focus(btn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Collapse sidebar');

    rerender(
      <Tooltip content="Collapse sidebar" disabled>
        <button type="button">Toggle</button>
      </Tooltip>,
    );
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('locks interactive subtree with UiLock when locked', () => {
    const onClick = vi.fn();
    const { container, rerender } = render(
      <UiLock locked={true} showOverlay label="Saving changes">
        <button type="button" onClick={onClick}>
          Save
        </button>
      </UiLock>,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute('aria-busy', 'true');
    const inertWrapper = root.firstElementChild as HTMLElement;
    expect(inertWrapper).toHaveAttribute('inert');
    expect(screen.getByText('Saving changes')).toBeInTheDocument();

    rerender(
      <UiLock locked={false} showOverlay label="Saving changes">
        <button type="button" onClick={onClick}>
          Save
        </button>
      </UiLock>,
    );
    expect(root).toHaveAttribute('aria-busy', 'false');
    expect(inertWrapper).not.toHaveAttribute('inert');
    expect(screen.queryByText('Saving changes')).not.toBeInTheDocument();
  });

  it('computes initials and renders UserAvatar circle', () => {
    expect(computeUserInitials('Ada', 'Lovelace', 'ada@example.test')).toBe('AL');
    expect(computeUserInitials('Ada', '', 'ada@example.test')).toBe('AD');
    expect(computeUserInitials('', '', 'ada@example.test')).toBe('A');

    render(<UserAvatar firstName="Ada" lastName="Lovelace" email="ada@example.test" />);
    const avatar = screen.getByRole('img', { name: 'Avatar for Ada Lovelace' });
    expect(avatar).toHaveTextContent('AL');
  });

  it('renders gradient Button variant using ViralLens blue-orange gradient token', () => {
    render(<Button variant="gradient">Ask</Button>);
    const btn = screen.getByRole('button', { name: 'Ask' });
    expect(btn.className).toContain('--gradient-vl-blue-orange');
  });
});
