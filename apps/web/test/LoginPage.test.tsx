import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/(auth)/login/page';
import { ApiError } from '@/lib/api';

const mockPush = vi.fn();
const mockLogin = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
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
      login: (input: unknown) => mockLogin(input),
    },
  };
});

function renderLogin() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LoginPage />
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a live cooldown countdown, locks the form with UiLock, and unlocks automatically when expired', async () => {
    mockLogin.mockRejectedValueOnce(
      new ApiError(
        429,
        'RATE_LIMITED',
        'Too many failed attempts. Try again in 30 seconds.',
        undefined,
        30,
      ),
    );

    const { container } = renderLogin();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong-password-123' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      await Promise.resolve();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many failed attempts. Try again in 0:30.',
    );
    const submitBtn = screen.getByRole('button', { name: 'Locked (0:30)' });
    expect(submitBtn).toBeDisabled();
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many failed attempts. Try again in 0:27.',
    );
    expect(screen.getByRole('button', { name: 'Locked (0:27)' })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(27000);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeInTheDocument();
  });
});
