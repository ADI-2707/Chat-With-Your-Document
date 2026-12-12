'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

export interface UiLockProps {
  locked: boolean;
  children: ReactNode;
  label?: string;
  showOverlay?: boolean;
  className?: string;
}

export function UiLock({ locked, children, label, showOverlay = false, className }: UiLockProps) {
  return (
    <div className={cn('relative', className)} aria-busy={locked}>
      <div
        inert={locked ? true : undefined}
        className={cn(
          'transition-opacity duration-(--duration-fast)',
          locked ? 'pointer-events-none select-none opacity-65' : '',
        )}
      >
        {children}
      </div>
      {locked && showOverlay ? (
        <div
          aria-live="polite"
          className="absolute inset-0 z-10 flex items-center justify-center rounded-(--radius-md) bg-(--color-surface)/60 backdrop-blur-[1px]"
        >
          <span className="inline-flex items-center gap-2 rounded-(--radius-pill) border border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-[length:var(--text-small)] font-medium text-(--color-text) shadow-(--shadow-card)">
            <Spinner className="h-3.5 w-3.5 text-(--color-brand)" />
            <span>{label ?? 'Working…'}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
