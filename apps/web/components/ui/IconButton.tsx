import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type IconButtonVariant = 'ghost' | 'outline' | 'dangerGhost';
export type IconButtonSize = 'sm' | 'md';

const variantStyles: Record<IconButtonVariant, string> = {
  ghost: 'text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
  outline:
    'border border-(--color-border) text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
  dangerGhost:
    'text-(--color-text-secondary) hover:bg-(--color-danger-soft) hover:text-(--color-danger)',
};

const sizeStyles: Record<IconButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
};

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}

export function IconButton({
  variant = 'ghost',
  size = 'sm',
  type = 'button',
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center rounded-(--radius-md) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) disabled:pointer-events-none disabled:opacity-50',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...props}
    />
  );
}
