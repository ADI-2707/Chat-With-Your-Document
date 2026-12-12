'use client';

import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function ArrowLink({
  href,
  children,
  className,
  tone = 'brand',
}: {
  href: string;
  children: ReactNode;
  className?: string;
  tone?: 'brand' | 'light';
}) {
  const toneClass =
    tone === 'light'
      ? 'text-white hover:text-white'
      : 'text-(--color-brand-text) hover:text-(--color-brand)';

  const sharedClass = cn(
    'group inline-flex items-center gap-2 rounded-(--radius-sm) font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
    toneClass,
    className,
  );

  const arrowIcon = (
    <svg
      className="h-4 w-4 transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:translate-x-1"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
    >
      <path d="M4 10h12m0 0l-4.5-4.5M16 10l-4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  if (href.startsWith('#')) {
    function handleHashClick(event: MouseEvent<HTMLAnchorElement>) {
      const target = document.getElementById(href.slice(1));
      if (!target) {
        return;
      }
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', href);
    }

    return (
      <a href={href} onClick={handleHashClick} className={sharedClass}>
        <span>{children}</span>
        {arrowIcon}
      </a>
    );
  }

  return (
    <Link href={href} className={sharedClass}>
      <span>{children}</span>
      {arrowIcon}
    </Link>
  );
}
