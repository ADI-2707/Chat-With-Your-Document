import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const skeletonVariants = cva('animate-pulse bg-(--color-surface-muted)', {
  variants: {
    variant: {
      text: 'h-4 w-full rounded-(--radius-sm)',
      circle: 'rounded-full shrink-0',
      rect: 'rounded-(--radius-sm)',
      pill: 'h-7 rounded-(--radius-pill)',
      card: 'rounded-(--radius-lg) border border-(--color-border)',
    },
  },
  defaultVariants: {
    variant: 'rect',
  },
});

export interface SkeletonProps extends VariantProps<typeof skeletonVariants> {
  className?: string;
  lines?: number;
}

export function Skeleton({ variant = 'rect', className, lines = 1 }: SkeletonProps) {
  if (lines > 1) {
    return (
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: lines }, (_, idx) => {
          const isLast = idx === lines - 1;
          return (
            <div
              key={idx}
              className={cn(
                skeletonVariants({ variant: variant === 'rect' ? 'text' : variant }),
                isLast ? 'w-3/4' : 'w-full',
                className,
              )}
            />
          );
        })}
      </div>
    );
  }

  return <div aria-hidden="true" className={cn(skeletonVariants({ variant }), className)} />;
}
