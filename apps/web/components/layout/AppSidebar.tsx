'use client';

import { APP_VERSION, type ConversationSummary } from '@lens/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import {
  ChatBubbleIcon,
  CloseIcon,
  LibraryIcon,
  PlusIcon,
  SettingsIcon,
  SidebarCollapseIcon,
  SignOutIcon,
} from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { UiLock } from '@/components/ui/UiLock';
import { cn } from '@/lib/cn';

export interface AppSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  conversations: ConversationSummary[];
  loadingInitial: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  signingOut: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onLoadMore: () => void;
  onSignOut: () => void;
}

const navItems = [
  { href: '/library', label: 'Library', tooltip: 'Library & Upload', icon: LibraryIcon },
  { href: '/chat', label: 'Chats', tooltip: 'Chats', icon: ChatBubbleIcon },
  { href: '/settings', label: 'Settings', tooltip: 'Settings', icon: SettingsIcon },
] as const;

export function AppSidebar({
  collapsed,
  mobileOpen,
  conversations,
  loadingInitial,
  loadingMore,
  hasMore,
  signingOut,
  onToggleCollapse,
  onCloseMobile,
  onLoadMore,
  onSignOut,
}: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onCloseMobile();
  }, [pathname, onCloseMobile]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    if (!hasMore || loadingMore || loadingInitial) {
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
        root: scrollContainerRef.current,
        rootMargin: '80px',
      },
    );
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, loadingMore, loadingInitial, onLoadMore]);

  const isCompact = collapsed && !mobileOpen;

  return (
    <>
      {mobileOpen ? (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <aside
        aria-label="Sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-(--color-border) bg-(--color-surface) transition-[width,transform] duration-(--duration-base) ease-(--ease-out) lg:static lg:z-30 lg:translate-x-0 lg:shrink-0',
          mobileOpen ? 'translate-x-0 shadow-(--shadow-float)' : '-translate-x-full',
          isCompact ? 'w-(--sidebar-width-collapsed)' : 'w-(--sidebar-width-expanded)',
        )}
      >
        <div
          className={cn(
            'border-b border-(--color-border)',
            isCompact ? 'flex flex-col items-center gap-3 px-2 py-3' : 'p-4',
          )}
        >
          <div
            className={cn(
              'flex items-center',
              isCompact ? 'justify-center' : 'justify-between gap-2',
            )}
          >
            {isCompact ? (
              <Tooltip content="Expand sidebar" side="right">
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Expand sidebar"
                  aria-expanded={false}
                  className="group relative inline-flex h-9 w-9 items-center justify-center rounded-(--radius-md) bg-[image:var(--gradient-vl-blue-orange)] font-[family-name:var(--font-display)] text-[length:var(--text-small)] font-bold text-white shadow-(--shadow-card) transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) cursor-pointer"
                >
                  <span className="transition-opacity duration-(--duration-fast) group-hover:opacity-0 group-focus-visible:opacity-0">
                    LD
                  </span>
                  <SidebarCollapseIcon
                    collapsed={true}
                    className="absolute opacity-0 transition-opacity duration-(--duration-fast) group-hover:opacity-100 group-focus-visible:opacity-100"
                  />
                </button>
              </Tooltip>
            ) : (
              <>
                <Link href="/" className="flex flex-col" aria-label="Lens Docs home">
                  <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h3)] font-semibold tracking-tight text-(--color-text)">
                    Lens Docs
                  </span>
                  <span className="text-[length:var(--text-micro)] text-(--color-text-secondary)">
                    by ViralLens
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  aria-expanded={true}
                  className="hidden h-8 w-8 items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-muted) hover:text-(--color-text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) lg:inline-flex cursor-pointer"
                >
                  <SidebarCollapseIcon collapsed={false} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-muted) hover:text-(--color-text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) lg:hidden cursor-pointer"
            >
              <CloseIcon />
            </button>
          </div>

          <Tooltip content="New chat" side="right" disabled={!isCompact} className="w-full">
            <Button
              size="sm"
              className={cn(isCompact ? 'mt-0 h-9 w-full px-0' : 'mt-4 w-full')}
              aria-label="New chat"
              onClick={() => {
                onCloseMobile();
                router.push('/chat');
              }}
            >
              <PlusIcon />
              {!isCompact ? <span>New chat</span> : null}
            </Button>
          </Tooltip>
        </div>

        <nav className={cn('space-y-1', isCompact ? 'p-2' : 'p-3')} aria-label="Primary navigation">
          {navItems.map((item) => {
            const active =
              pathname === item.href || (item.href === '/chat' && pathname.startsWith('/chat/'));
            const Icon = item.icon;
            return (
              <Tooltip
                key={item.href}
                content={item.tooltip}
                side="right"
                disabled={!isCompact}
                className="w-full"
              >
                <Link
                  href={item.href}
                  aria-label={item.label}
                  className={cn(
                    'flex items-center rounded-(--radius-md) py-2 text-[length:var(--text-small)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
                    isCompact ? 'w-full justify-center px-0' : 'gap-2.5 px-3',
                    active
                      ? 'bg-(--color-brand-soft) text-(--color-brand-text)'
                      : 'text-(--color-text-secondary) hover:bg-(--color-surface-muted) hover:text-(--color-text)',
                  )}
                >
                  <Icon className="shrink-0" />
                  {!isCompact ? <span>{item.label}</span> : null}
                </Link>
              </Tooltip>
            );
          })}
        </nav>

        {!isCompact ? (
          <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <p className="px-3 pb-1.5 text-[length:var(--text-micro)] font-medium uppercase tracking-[0.08em] text-(--color-text-muted)">
              Recent chats
            </p>
            {loadingInitial ? (
              <div className="space-y-2 px-3 pt-1" data-testid="sidebar-chats-skeleton">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-11/12" />
                <Skeleton className="h-7 w-4/5" />
                <Skeleton className="h-7 w-5/6" />
              </div>
            ) : conversations.length === 0 ? (
              <p className="px-3 py-2 text-[length:var(--text-micro)] text-(--color-text-muted)">
                No conversations yet.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {conversations.map((conv) => {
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

            {loadingMore ? (
              <div className="space-y-2 px-3 pt-2" data-testid="sidebar-chats-loading-more">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-3/4" />
              </div>
            ) : null}

            {hasMore ? (
              <div ref={sentinelRef} className="h-4 w-full" data-testid="sidebar-chats-sentinel" />
            ) : null}
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <div
          className={cn(
            'border-t border-(--color-border)',
            isCompact ? 'flex flex-col items-center gap-2 p-2' : 'space-y-2 p-3',
          )}
        >
          <UiLock locked={signingOut} className="w-full">
            <Tooltip content="Sign out" side="right" disabled={!isCompact} className="w-full">
              <Button
                variant="secondary"
                size="sm"
                aria-label="Sign out"
                className={cn(isCompact ? 'h-9 w-full px-0' : 'w-full')}
                loading={signingOut}
                onClick={onSignOut}
              >
                <SignOutIcon />
                {!isCompact ? <span>Sign out</span> : null}
              </Button>
            </Tooltip>
          </UiLock>

          <Tooltip
            content={`Lens Docs v${APP_VERSION}`}
            side="right"
            disabled={!isCompact}
            className="w-full justify-center"
          >
            <p
              className={cn(
                'font-mono text-[length:var(--text-micro)] text-(--color-text-muted)',
                isCompact ? 'text-center' : 'px-1 text-center',
              )}
            >
              {isCompact ? `v${APP_VERSION}` : `Version ${APP_VERSION}`}
            </p>
          </Tooltip>
        </div>
      </aside>
    </>
  );
}
