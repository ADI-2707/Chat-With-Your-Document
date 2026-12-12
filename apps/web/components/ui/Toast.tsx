'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, CloseIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

export type ToastVariant = 'success' | 'error';

export interface ToastOptions {
  duration?: number;
}

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
  exiting: boolean;
}

const EXIT_DURATION_MS = 220;
const MAX_TOASTS = 4;
const DEFAULT_DURATIONS: Record<ToastVariant, number> = {
  success: 3600,
  error: 4500,
};

let nextId = 1;
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();
const dismissTimers = new Map<number, ReturnType<typeof setTimeout>>();
const removeTimers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function clearTimers(id: number) {
  const dismissTimer = dismissTimers.get(id);
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimers.delete(id);
  }
  const removeTimer = removeTimers.get(id);
  if (removeTimer) {
    clearTimeout(removeTimer);
    removeTimers.delete(id);
  }
}

function dismissToast(id: number) {
  const existing = toasts.find((item) => item.id === id);
  if (!existing || existing.exiting) {
    return;
  }
  const dismissTimer = dismissTimers.get(id);
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimers.delete(id);
  }
  toasts = toasts.map((item) => (item.id === id ? { ...item, exiting: true } : item));
  emit();

  const removeTimer = setTimeout(() => {
    clearTimers(id);
    toasts = toasts.filter((item) => item.id !== id);
    emit();
  }, EXIT_DURATION_MS);
  removeTimers.set(id, removeTimer);
}

function pushToast(variant: ToastVariant, message: string, options?: ToastOptions): number {
  const id = nextId++;
  const duration = options?.duration ?? DEFAULT_DURATIONS[variant];
  const entry: ToastItem = { id, variant, message, exiting: false };
  const nextList = [...toasts, entry];
  if (nextList.length > MAX_TOASTS) {
    const overflow = nextList.slice(0, nextList.length - MAX_TOASTS);
    for (const removed of overflow) {
      clearTimers(removed.id);
    }
    toasts = nextList.slice(nextList.length - MAX_TOASTS);
  } else {
    toasts = nextList;
  }
  emit();

  const dismissTimer = setTimeout(() => {
    dismissToast(id);
  }, duration);
  dismissTimers.set(id, dismissTimer);

  return id;
}

function clearAllToasts() {
  for (const item of toasts) {
    clearTimers(item.id);
  }
  toasts = [];
  emit();
}

export const toast = {
  success: (message: string, options?: ToastOptions) => pushToast('success', message, options),
  error: (message: string, options?: ToastOptions) => pushToast('error', message, options),
  dismiss: (id: number) => dismissToast(id),
  clear: () => clearAllToasts(),
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>(toasts);

  useEffect(() => {
    const sync = () => setItems(toasts);
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col-reverse gap-2"
    >
      {items.map((item) => {
        const isSuccess = item.variant === 'success';
        return (
          <div
            key={item.id}
            role={isSuccess ? 'status' : 'alert'}
            className={cn(
              'pointer-events-auto flex items-center gap-2.5 rounded-(--radius-md) border px-3.5 py-2.5 text-[length:var(--text-small)] font-medium shadow-(--shadow-float)',
              isSuccess
                ? 'border-(--color-success)/25 bg-(--color-success-soft) text-(--color-success)'
                : 'border-(--color-danger)/25 bg-(--color-danger-soft) text-(--color-danger)',
              item.exiting ? 'toast-exit' : 'toast-enter',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white',
                isSuccess ? 'bg-(--color-success)' : 'bg-(--color-danger)',
              )}
            >
              {isSuccess ? <CheckIcon className="h-3 w-3" /> : <CloseIcon className="h-3 w-3" />}
            </span>
            <span className="min-w-0 flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className={cn(
                'flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-(--radius-sm) opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
                isSuccess ? 'text-(--color-success)' : 'text-(--color-danger)',
              )}
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
