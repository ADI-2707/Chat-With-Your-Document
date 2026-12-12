import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type AlertVariant = 'danger';

const variantStyles: Record<AlertVariant, string> = {
  danger: 'bg-(--color-danger-soft) text-(--color-danger)',
};

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

export function Alert({ variant = 'danger', className, role = 'alert', ...props }: AlertProps) {
  return (
    <div
      role={role}
      className={cn(
        'rounded-(--radius-md) px-3 py-2 text-[length:var(--text-small)]',
        variantStyles[variant],
        className,
      )}
      {...props}
    />
  );
}
