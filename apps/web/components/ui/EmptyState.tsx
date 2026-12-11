import type { ReactNode } from 'react';
import { ArrowLink } from './ArrowLink';
import { Card } from './Card';

export function EmptyState({
  icon,
  title,
  description,
  ctaLabel,
  ctaHref,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  return (
    <Card className="flex flex-col items-center py-12 text-center">
      <div className="mb-3 text-(--color-text-muted)">{icon}</div>
      <h3 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">{title}</h3>
      <p className="mt-1 max-w-md text-[length:var(--text-small)] text-(--color-text-secondary)">
        {description}
      </p>
      {ctaLabel && ctaHref ? (
        <div className="mt-4">
          <ArrowLink href={ctaHref}>{ctaLabel}</ArrowLink>
        </div>
      ) : null}
    </Card>
  );
}
