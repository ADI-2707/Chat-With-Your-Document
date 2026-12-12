'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Skeleton } from './Skeleton';

export interface InfiniteScrollSentinelProps {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  rootRef?: RefObject<HTMLElement | null>;
  rootMargin?: string;
  skeleton?: ReactNode;
  testId?: string;
  loadingTestId?: string;
}

export function InfiniteScrollSentinel({
  hasMore,
  loading,
  onLoadMore,
  rootRef,
  rootMargin = '80px',
  skeleton,
  testId,
  loadingTestId,
}: InfiniteScrollSentinelProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasMore || loading) {
      return;
    }
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore();
        }
      },
      {
        root: rootRef?.current ?? null,
        rootMargin,
      },
    );
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, loading, onLoadMore, rootRef, rootMargin]);

  return (
    <>
      {loading ? (
        <div data-testid={loadingTestId} aria-live="polite">
          {skeleton ?? <Skeleton lines={2} />}
        </div>
      ) : null}
      {hasMore ? <div ref={sentinelRef} className="h-4 w-full" data-testid={testId} /> : null}
    </>
  );
}
