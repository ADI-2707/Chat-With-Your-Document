'use client';

import { MAX_QUESTION_LENGTH } from '@lens/shared';
import type { KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';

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

  return (
    <div className="flex items-end gap-2 rounded-(--radius-lg) border border-(--color-border) bg-(--color-surface) p-3 shadow-(--shadow-card)">
      <textarea
        rows={2}
        value={value}
        maxLength={MAX_QUESTION_LENGTH}
        disabled={streaming || disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask a question about your documents… (Enter to send, Shift+Enter for new line)"
        aria-label="Ask a question"
        className="min-h-[44px] flex-1 resize-none bg-transparent text-[length:var(--text-body)] text-(--color-text) placeholder:text-(--color-text-muted) focus:outline-none"
      />
      {streaming ? (
        <Button variant="secondary" size="sm" onClick={onStop}>
          Stop
        </Button>
      ) : (
        <Button size="sm" disabled={disabled || value.trim().length === 0} onClick={onSubmit}>
          Ask
        </Button>
      )}
    </div>
  );
}
