'use client';

import type { UserDto } from '@lens/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { MenuIcon, SettingsIcon, SignOutIcon } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { UiLock } from '@/components/ui/UiLock';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useTopbarSlot } from './TopbarSlotContext';

function resolveRouteLabel(pathname: string): string {
  if (pathname.startsWith('/library')) {
    return 'Document Library';
  }
  if (pathname.startsWith('/settings')) {
    return 'Account Settings';
  }
  if (pathname.startsWith('/chat')) {
    return 'Workspace Chat';
  }
  return 'Lens Docs';
}

export interface AppTopbarProps {
  user?: UserDto;
  loadingUser: boolean;
  signingOut: boolean;
  onOpenMobileMenu: () => void;
  onSignOut: () => void;
}

export function AppTopbar({
  user,
  loadingUser,
  signingOut,
  onOpenMobileMenu,
  onSignOut,
}: AppTopbarProps) {
  const pathname = usePathname();
  const topbarSlot = useTopbarSlot();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    function handlePointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const fullName = [user?.firstName?.trim(), user?.lastName?.trim()].filter(Boolean).join(' ');

  return (
    <header className="flex h-(--topbar-height) shrink-0 items-center justify-between gap-2 border-b border-(--color-border) bg-(--color-surface) px-(--gutter-mobile) sm:px-(--gutter-tablet) lg:px-(--gutter-desktop)">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Tooltip content="Open navigation" side="bottom">
          <IconButton
            variant="outline"
            size="md"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation"
            className="lg:hidden"
          >
            <MenuIcon />
          </IconButton>
        </Tooltip>

        <div
          ref={topbarSlot?.setTitleEl}
          className={
            topbarSlot?.hasCustomTitle ? 'flex min-w-0 flex-1 items-center gap-2.5' : 'hidden'
          }
        />

        {!topbarSlot?.hasCustomTitle ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-small)] font-semibold text-(--color-text) lg:hidden">
              Lens Docs
            </span>
            <span className="text-(--color-border) lg:hidden" aria-hidden="true">
              /
            </span>
            <span className="truncate text-[length:var(--text-small)] font-medium text-(--color-text-secondary)">
              {resolveRouteLabel(pathname)}
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div ref={topbarSlot?.setActionsEl} className="flex shrink-0 items-center gap-2" />
        <div className="relative flex shrink-0 items-center" ref={menuRef}>
          {loadingUser ? (
            <Skeleton variant="circle" className="h-9 w-9" />
          ) : user ? (
            <>
              <Tooltip content={fullName || 'Account'} side="bottom" disabled={menuOpen}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={fullName ? `Account menu for ${fullName}` : 'Account menu'}
                  className="inline-flex items-center gap-2 rounded-full p-0.5 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus) cursor-pointer"
                >
                  <UserAvatar
                    firstName={user.firstName}
                    lastName={user.lastName}
                    email={user.email}
                    size="md"
                  />
                </button>
              </Tooltip>

              {menuOpen ? (
                <div
                  role="menu"
                  aria-label="Account actions"
                  className="absolute right-0 top-full z-40 mt-2 w-60 rounded-(--radius-lg) border border-(--color-border) bg-(--color-surface) p-2 shadow-(--shadow-float)"
                >
                  <div className="border-b border-(--color-border) px-3 py-2">
                    <p className="truncate text-[length:var(--text-small)] font-semibold text-(--color-text)">
                      {fullName || 'Account'}
                    </p>
                    <p className="truncate text-[length:var(--text-micro)] text-(--color-text-secondary)">
                      {user.email}
                    </p>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-(--radius-md) px-3 py-2 text-[length:var(--text-small)] font-medium text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-muted) hover:text-(--color-text)"
                    >
                      <SettingsIcon />
                      <span>Settings</span>
                    </Link>

                    <UiLock locked={signingOut}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        role="menuitem"
                        loading={signingOut}
                        onClick={onSignOut}
                        className="w-full justify-start px-3 font-medium text-(--color-text-secondary) hover:bg-(--color-danger-soft) hover:text-(--color-danger)"
                      >
                        <SignOutIcon />
                        <span>Sign out</span>
                      </Button>
                    </UiLock>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
