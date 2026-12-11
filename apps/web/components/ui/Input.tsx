import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, error, hint, id, ...props },
  ref,
) {
  const inputId = id ?? props.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="text-[length:var(--text-small)] font-medium text-(--color-text)"
        >
          {label}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        className={cn(
          'h-10 w-full rounded-(--radius-md) border bg-(--color-surface) px-3 text-[length:var(--text-body)] text-(--color-text) placeholder:text-(--color-text-muted) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
          error ? 'border-(--color-danger)' : 'border-(--color-border)',
          className,
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error ? (
        <p className="text-[length:var(--text-small)] text-(--color-danger)">{error}</p>
      ) : hint ? (
        <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">{hint}</p>
      ) : null}
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, label, error, id, ...props },
  ref,
) {
  const inputId = id ?? props.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="text-[length:var(--text-small)] font-medium text-(--color-text)"
        >
          {label}
        </label>
      ) : null}
      <textarea
        ref={ref}
        id={inputId}
        className={cn(
          'w-full rounded-(--radius-md) border bg-(--color-surface) px-3 py-2 text-[length:var(--text-body)] text-(--color-text) placeholder:text-(--color-text-muted) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
          error ? 'border-(--color-danger)' : 'border-(--color-border)',
          className,
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error ? (
        <p className="text-[length:var(--text-small)] text-(--color-danger)">{error}</p>
      ) : null}
    </div>
  );
});
