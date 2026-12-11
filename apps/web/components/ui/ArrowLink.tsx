import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function ArrowLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex items-center gap-2 font-medium text-[--color-brand-text] transition-colors hover:text-[--color-brand] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-focus] rounded-[--radius-sm]',
        className,
      )}
    >
      <span>{children}</span>
      <svg
        className="h-4 w-4 transition-transform duration-[--duration-base] ease-[--ease-out] group-hover:translate-x-1"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
      >
        <path
          d="M4 10h12m0 0l-4.5-4.5M16 10l-4.5 4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
}
