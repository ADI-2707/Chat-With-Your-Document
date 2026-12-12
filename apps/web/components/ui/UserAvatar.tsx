import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const avatarVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-vl-blue-orange)] font-semibold uppercase tracking-wide text-white shadow-(--shadow-card) select-none ring-2 ring-white',
  {
    variants: {
      size: {
        sm: 'h-7 w-7 text-[length:var(--text-micro)]',
        md: 'h-9 w-9 text-[length:var(--text-small)]',
        lg: 'h-11 w-11 text-[length:var(--text-body)]',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

export function computeUserInitials(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();
  if (first && last) {
    return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
  }
  if (first) {
    return first.slice(0, 2).toUpperCase();
  }
  if (last) {
    return last.slice(0, 2).toUpperCase();
  }
  const fallback = (email ?? '').trim();
  return fallback ? (fallback[0] ?? 'U').toUpperCase() : 'U';
}

export interface UserAvatarProps extends VariantProps<typeof avatarVariants> {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  className?: string;
}

export function UserAvatar({
  firstName,
  lastName,
  email,
  size = 'md',
  className,
}: UserAvatarProps) {
  const initials = computeUserInitials(firstName, lastName, email);
  const fullName = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ');

  return (
    <span
      role="img"
      aria-label={fullName ? `Avatar for ${fullName}` : 'User avatar'}
      className={cn(avatarVariants({ size }), className)}
    >
      {initials}
    </span>
  );
}
