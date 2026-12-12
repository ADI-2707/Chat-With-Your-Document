'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Spinner';
import { authApi, conversationsApi, registerUnauthorizedHandler } from '@/lib/api';
import { cn } from '@/lib/cn';

export default function AppShellLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      queryClient.clear();
    });
  }, [queryClient]);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
    retry: false,
  });

  useEffect(() => {
    if (meQuery.isError) {
      queryClient.clear();
      router.replace('/login');
    }
  }, [meQuery.isError, queryClient, router]);

  const conversationsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: () => conversationsApi.list(),
    enabled: Boolean(meQuery.data?.user),
  });

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.clear();
      router.push('/login');
    },
    onError: () => {
      toast.error('Failed to sign out.');
    },
  });

  const navItems = [
    { href: '/library', label: 'Library' },
    { href: '/chat', label: 'Chats' },
    { href: '/settings', label: 'Settings' },
  ];

  return (
    <div className="flex min-h-screen bg-(--color-bg) text-(--color-text)">
      <aside className="flex w-[240px] shrink-0 flex-col border-r border-(--color-border) bg-(--color-surface)">
        <div className="border-b border-(--color-border) p-4">
          <Link href="/" className="flex flex-col">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h3)] font-semibold tracking-tight text-(--color-text)">
              Lens Docs
            </span>
            <span className="text-[length:var(--text-micro)] text-(--color-text-secondary)">
              by ViralLens
            </span>
          </Link>
          <Button
            className="mt-4 w-full"
            size="sm"
            onClick={() => {
              router.push('/chat');
            }}
          >
            New chat
          </Button>
        </div>

        <nav className="space-y-1 p-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active =
              pathname === item.href || (item.href === '/chat' && pathname.startsWith('/chat/'));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'block rounded-(--radius-md) px-3 py-2 text-[length:var(--text-small)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
                  active
                    ? 'bg-(--color-brand-soft) text-(--color-brand-text)'
                    : 'text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex-1 overflow-y-auto px-3 py-2">
          <p className="px-3 pb-1 text-[length:var(--text-micro)] font-medium uppercase tracking-[0.08em] text-(--color-text-muted)">
            Recent chats
          </p>
          {conversationsQuery.isLoading ? (
            <div className="space-y-2 px-3 pt-1">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-4/5" />
            </div>
          ) : (
            <ul className="space-y-0.5">
              {(conversationsQuery.data?.items ?? []).map((conv) => {
                const active = pathname === `/chat/${conv.id}`;
                return (
                  <li key={conv.id}>
                    <Link
                      href={`/chat/${conv.id}`}
                      className={cn(
                        'block truncate rounded-(--radius-sm) px-3 py-1.5 text-[length:var(--text-small)] transition-colors',
                        active
                          ? 'bg-(--color-surface-muted) font-medium text-(--color-text)'
                          : 'text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
                      )}
                      title={conv.title}
                    >
                      {conv.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-(--color-border) p-3">
          {meQuery.isLoading ? (
            <Skeleton className="h-8 w-full" />
          ) : meQuery.data?.user ? (
            <div className="space-y-2">
              <p
                className="truncate px-1 text-[length:var(--text-small)] text-(--color-text-secondary)"
                title={meQuery.data.user.email}
              >
                {meQuery.data.user.email}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                loading={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                Sign out
              </Button>
            </div>
          ) : null}
        </div>
      </aside>

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
