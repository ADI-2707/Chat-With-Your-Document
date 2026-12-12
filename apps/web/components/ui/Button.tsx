import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-(--radius-md) font-medium transition-colors duration-(--duration-fast) ease-(--ease-out) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'bg-(--color-brand) text-(--color-on-brand) hover:bg-(--color-brand-hover)',
        gradient:
          'bg-[image:var(--gradient-vl-blue-orange)] text-(--color-on-brand) shadow-(--shadow-card) hover:bg-[image:var(--gradient-vl-blue-orange-hover)] hover:shadow-(--shadow-glow-brand)',
        secondary:
          'bg-(--color-surface) text-(--color-text) border border-(--color-border) hover:bg-(--color-surface-muted)',
        ghost:
          'text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
        danger: 'text-(--color-danger) hover:bg-(--color-danger-soft)',
      },
      size: {
        sm: 'h-9 px-3 text-[length:var(--text-small)]',
        md: 'h-10 px-4 text-[length:var(--text-body)]',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}
