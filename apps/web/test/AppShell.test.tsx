import { APP_VERSION, type PaginatedConversations, type UserDto } from '@lens/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppShellLayout from '@/app/(app)/layout';
import { TopbarActionsPortal, TopbarTitlePortal } from '@/components/layout/TopbarSlotContext';

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockMe = vi.fn<() => Promise<{ user: UserDto }>>();
const mockLogout = vi.fn<() => Promise<void>>();
const mockConversationsList =
  vi.fn<(params?: { cursor?: string | null; limit?: number }) => Promise<PaginatedConversations>>();

let intersectionCallback: IntersectionObserverCallback | null = null;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = '';
  readonly scrollMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];

  constructor(callback: IntersectionObserverCallback) {
    intersectionCallback = callback;
  }

  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn(() => []);
}

vi.mock('next/navigation', () => ({
  usePathname: () => '/chat',
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock('@/components/ui/Toast', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      me: () => mockMe(),
      logout: () => mockLogout(),
    },
    conversationsApi: {
      ...actual.conversationsApi,
      list: (params?: { cursor?: string | null; limit?: number }) => mockConversationsList(params),
    },
  };
});

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AppShellLayout>
        <div>Workspace content</div>
      </AppShellLayout>
    </QueryClientProvider>,
  );
}

describe('AppShellLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    intersectionCallback = null;
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    mockLogout.mockResolvedValue(undefined);
    mockMe.mockResolvedValue({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'ada@example.test',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
    });
  });

  it('shows avatar circle in topbar, hides email in sidebar, and displays version in sidebar footer', async () => {
    mockConversationsList.mockResolvedValue({
      items: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          title: 'First chat',
          createdAt: '2026-12-12T00:00:00.000Z',
          updatedAt: '2026-12-12T00:00:00.000Z',
        },
      ],
      nextCursor: null,
    });

    renderShell();

    const avatar = await screen.findByRole('img', { name: 'Avatar for Ada Lovelace' });
    expect(avatar).toHaveTextContent('AL');

    const sidebar = screen.getByLabelText('Sidebar');
    expect(within(sidebar).queryByText('ada@example.test')).not.toBeInTheDocument();
    expect(within(sidebar).getByText(`Version ${APP_VERSION}`)).toBeInTheDocument();
    expect(within(sidebar).getByRole('button', { name: 'Sign out' }).className).toContain(
      'hover:text-(--color-danger)',
    );
  });

  it('collapses and expands via sidebar icon without toggle tooltips and keeps centered version', async () => {
    mockConversationsList.mockResolvedValue({ items: [], nextCursor: null });

    renderShell();

    const collapseBtn = await screen.findByRole('button', { name: 'Collapse sidebar' });
    expect(collapseBtn.querySelector('svg')).not.toBeNull();

    fireEvent.mouseEnter(collapseBtn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.click(collapseBtn);

    const expandBtn = await screen.findByRole('button', { name: 'Expand sidebar' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('Sidebar').className).toContain('--sidebar-width-collapsed');
    expect(screen.queryByRole('link', { name: 'Lens Docs home' })).not.toBeInTheDocument();

    const compactVersion = screen.getByText(`v${APP_VERSION}`);
    expect(compactVersion.className).toContain('text-center');

    fireEvent.mouseEnter(expandBtn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(await screen.findByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const expandedVersion = screen.getByText(`Version ${APP_VERSION}`);
    expect(expandedVersion.className).toContain('text-center');
  });

  it('paginates sidebar chats with infinite scroll and shows Skeleton while loading next page', async () => {
    let resolvePage2!: (val: PaginatedConversations) => void;
    mockConversationsList.mockImplementation(async (params) => {
      if (!params?.cursor) {
        return {
          items: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              title: 'Chat Page One',
              createdAt: '2026-12-12T01:00:00.000Z',
              updatedAt: '2026-12-12T01:00:00.000Z',
            },
          ],
          nextCursor: 'cursor-page-2',
        };
      }
      return new Promise((resolve) => {
        resolvePage2 = resolve;
      });
    });

    renderShell();

    expect(await screen.findByText('Chat Page One')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-chats-sentinel')).toBeInTheDocument();

    act(() => {
      intersectionCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    await waitFor(() => {
      expect(mockConversationsList).toHaveBeenCalledWith({
        limit: 20,
        cursor: 'cursor-page-2',
      });
    });
    expect(screen.getByTestId('sidebar-chats-loading-more')).toBeInTheDocument();

    act(() => {
      resolvePage2({
        items: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            title: 'Chat Page Two',
            createdAt: '2026-12-12T00:30:00.000Z',
            updatedAt: '2026-12-12T00:30:00.000Z',
          },
        ],
        nextCursor: null,
      });
    });

    expect(await screen.findByText('Chat Page Two')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-chats-sentinel')).not.toBeInTheDocument();
  });

  it('uses unified heading typography and renders portal title/actions inside single topbar', async () => {
    mockConversationsList.mockResolvedValue({ items: [], nextCursor: null });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={client}>
        <AppShellLayout>
          <div>Workspace content</div>
        </AppShellLayout>
      </QueryClientProvider>,
    );

    const routeHeading = await screen.findByText('Workspace Chat');
    expect(routeHeading.className).toContain('text-[length:var(--text-h3)]');
    expect(routeHeading.className).toContain('font-semibold');

    rerender(
      <QueryClientProvider client={client}>
        <AppShellLayout>
          <TopbarTitlePortal>
            <h1>New conversation</h1>
          </TopbarTitlePortal>
          <TopbarActionsPortal>
            <button type="button">Show sources</button>
          </TopbarActionsPortal>
        </AppShellLayout>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'New conversation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show sources' })).toBeInTheDocument();
    expect(screen.queryByText('Workspace Chat')).not.toBeInTheDocument();
  });
});
