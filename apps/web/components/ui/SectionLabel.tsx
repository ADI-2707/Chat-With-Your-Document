import { cn } from '@/lib/cn';

export function SectionLabel({
  number,
  label,
  className,
}: {
  number: string;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 text-[length:var(--text-micro)] font-medium uppercase tracking-[0.08em] text-[--color-brand-text]',
        className,
      )}
    >
      <span className="font-mono">{number}</span>
      <span aria-hidden="true">—</span>
      <span>{label}</span>
    </div>
  );
}
