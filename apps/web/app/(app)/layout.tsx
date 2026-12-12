'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from '@/components/ui/Toast';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { AppTopbar } from '@/components/layout/AppTopbar';
import { TopbarSlotProvider } from '@/components/layout/TopbarSlotContext';
import { authApi, conversationsApi, registerUnauthorizedHandler } from '@/lib/api';

const SIDEBAR_STORAGE_KEY = 'lens_sidebar_collapsed';
const CONVERSATIONS_PAGE_SIZE = 20;

export default function AppShellLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === 'true') {
        setCollapsed(true);
      }
    } catch {
      setCollapsed(false);
    }
  }, []);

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

  const conversationsQuery = useInfiniteQuery({
    queryKey: ['conversations'],
    queryFn: ({ pageParam }) =>
      conversationsApi.list({
        limit: CONVERSATIONS_PAGE_SIZE,
        cursor: pageParam,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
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

  const conversations = useMemo(
    () => (conversationsQuery.data?.pages ?? []).flatMap((page) => page.items),
    [conversationsQuery.data],
  );

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        return next;
      }
      return next;
    });
  }, []);

  const handleCloseMobile = useCallback(() => {
    setMobileOpen(false);
  }, []);

  const handleLoadMore = useCallback(() => {
    if (conversationsQuery.hasNextPage && !conversationsQuery.isFetchingNextPage) {
      void conversationsQuery.fetchNextPage();
    }
  }, [conversationsQuery]);

  return (
    <div className="flex h-dvh overflow-hidden bg-(--color-bg) text-(--color-text)">
      <AppSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        conversations={conversations}
        loadingInitial={conversationsQuery.isLoading}
        loadingMore={conversationsQuery.isFetchingNextPage}
        hasMore={Boolean(conversationsQuery.hasNextPage)}
        signingOut={logoutMutation.isPending}
        onToggleCollapse={handleToggleCollapse}
        onCloseMobile={handleCloseMobile}
        onLoadMore={handleLoadMore}
        onSignOut={() => logoutMutation.mutate()}
      />

      <TopbarSlotProvider>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <AppTopbar
            user={meQuery.data?.user}
            loadingUser={meQuery.isLoading}
            signingOut={logoutMutation.isPending}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onSignOut={() => logoutMutation.mutate()}
          />
          <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </TopbarSlotProvider>
    </div>
  );
}
