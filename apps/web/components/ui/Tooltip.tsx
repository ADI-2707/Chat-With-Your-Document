'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

interface TooltipCoords {
  top: number;
  left: number;
}

const transformBySide: Record<TooltipSide, string> = {
  top: '-translate-x-1/2 -translate-y-full',
  bottom: '-translate-x-1/2',
  left: '-translate-x-full -translate-y-1/2',
  right: '-translate-y-1/2',
};

function computeTooltipCoords(rect: DOMRect, side: TooltipSide): TooltipCoords {
  const offset = 8;
  switch (side) {
    case 'top':
      return { top: rect.top - offset, left: rect.left + rect.width / 2 };
    case 'bottom':
      return { top: rect.bottom + offset, left: rect.left + rect.width / 2 };
    case 'left':
      return { top: rect.top + rect.height / 2, left: rect.left - offset };
    case 'right':
      return { top: rect.top + rect.height / 2, left: rect.right + offset };
  }
}

export interface TooltipProps {
  content: string;
  side?: TooltipSide;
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
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const visible = open && !disabled && content.trim().length > 0;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) {
      return;
    }
    setCoords(computeTooltipCoords(el.getBoundingClientRect(), side));
  }, [side]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [visible, updatePosition]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <span
      ref={triggerRef}
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => {
        if (!disabled) {
          updatePosition();
          setOpen(true);
        }
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        if (!disabled) {
          updatePosition();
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
      {visible && coords && portalTarget
        ? createPortal(
            <span
              id={tooltipId}
              role="tooltip"
              style={{ top: coords.top, left: coords.left }}
              className={cn(
                'pointer-events-none fixed z-[9999] whitespace-nowrap rounded-(--radius-sm) bg-(--color-vl-ink-950) px-2.5 py-1 text-[length:var(--text-micro)] font-medium text-white shadow-(--shadow-float)',
                transformBySide[side],
              )}
            >
              {content}
            </span>,
            portalTarget,
          )
        : null}
    </span>
  );
}
