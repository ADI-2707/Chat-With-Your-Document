'use client';

import { MAX_QUESTION_LENGTH } from '@lens/shared';
import type { KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { UiLock } from '@/components/ui/UiLock';
import { cn } from '@/lib/cn';

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!streaming && !disabled && value.trim().length > 0) {
        onSubmit();
      }
    }
  }

  const nearLimit = value.length > MAX_QUESTION_LENGTH * 0.8;

  return (
    <div
      className={cn(
        'rounded-(--radius-lg) border border-(--color-border) bg-(--color-surface) p-2.5 shadow-(--shadow-card) transition-[border-color,box-shadow] sm:p-3.5',
        !disabled &&
          'focus-within:border-(--color-brand) focus-within:ring-2 focus-within:ring-(--color-focus)/25',
      )}
    >
      <div className="flex items-end gap-2 sm:gap-3">
        <UiLock locked={streaming || Boolean(disabled)} className="min-w-0 flex-1">
          <textarea
            rows={2}
            value={value}
            maxLength={MAX_QUESTION_LENGTH}
            disabled={streaming || disabled}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your documents… (Enter to send, Shift+Enter for new line)"
            aria-label="Ask a question"
            className="min-h-[44px] w-full resize-none bg-transparent text-[length:var(--text-body)] text-(--color-text) placeholder:text-(--color-text-muted) focus:outline-none disabled:cursor-not-allowed"
          />
        </UiLock>

        {streaming ? (
          <Button variant="secondary" size="sm" onClick={onStop} className="shrink-0">
            Stop
          </Button>
        ) : (
          <Button
            variant="gradient"
            size="sm"
            disabled={disabled || value.trim().length === 0}
            onClick={onSubmit}
            className="shrink-0 px-4"
          >
            Ask
          </Button>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-(--color-border)/60 pt-1.5 text-[length:var(--text-micro)] text-(--color-text-muted)">
        <span className="hidden sm:inline">Enter to send · Shift+Enter for new line</span>
        <span className="sm:hidden">Grounded answers with citations</span>
        {nearLimit ? (
          <span className="font-mono tabular-nums">
            {value.length}/{MAX_QUESTION_LENGTH}
          </span>
        ) : null}
      </div>
    </div>
  );
}
