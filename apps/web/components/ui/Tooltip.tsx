'use client';

import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const placementClasses: Record<'top' | 'bottom' | 'left' | 'right', string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

export interface TooltipProps {
  content: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function Tooltip({
  content,
  side = 'top',
  disabled = false,
  className,
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const visible = open && !disabled && content.trim().length > 0;

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => {
        if (!disabled) {
          setOpen(true);
        }
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        if (!disabled) {
          setOpen(true);
        }
      }}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setOpen(false);
        }
      }}
    >
      <span className="inline-flex w-full" aria-describedby={visible ? tooltipId : undefined}>
        {children}
      </span>
      {visible ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'pointer-events-none absolute z-50 whitespace-nowrap rounded-(--radius-sm) bg-(--color-vl-ink-950) px-2.5 py-1 text-[length:var(--text-micro)] font-medium text-white shadow-(--shadow-float)',
            placementClasses[side],
          )}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
