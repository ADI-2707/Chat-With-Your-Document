import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-[--radius-pill] px-2.5 py-0.5 text-[length:var(--text-micro)] font-medium tracking-[0.04em]',
  {
    variants: {
      variant: {
        neutral: 'bg-[--color-surface-muted] text-[--color-text-secondary]',
        processing: 'bg-[--color-brand-soft] text-[--color-brand-text]',
        ready: 'bg-[--color-success-soft] text-[--color-success]',
        failed: 'bg-[--color-danger-soft] text-[--color-danger]',
        warning: 'bg-[--color-warning-soft] text-[--color-warning]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {children}
    </span>
  );
}
