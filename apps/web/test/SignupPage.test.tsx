import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignupPage from '@/app/(auth)/signup/page';

const mockPush = vi.fn();
const mockSignup = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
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
      signup: (input: unknown) => mockSignup(input),
    },
  };
});

function renderSignup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SignupPage />
    </QueryClientProvider>,
  );
}

describe('SignupPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires first name and last name before calling signup API', async () => {
    renderSignup();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'correct horse battery staple' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(mockSignup).not.toHaveBeenCalled();
    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Last name')).toHaveAttribute('aria-invalid', 'true');
  });

  it('submits firstName and lastName, locks form via UiLock while pending, and navigates to library', async () => {
    let resolveSignup!: (val: unknown) => void;
    mockSignup.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignup = resolve;
        }),
    );

    const { container } = renderSignup();

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'correct horse battery staple' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(mockSignup).toHaveBeenCalledWith({
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.test',
        password: 'correct horse battery staple',
      });
    });

    const lockContainer = container.querySelector('[aria-busy="true"]');
    expect(lockContainer).not.toBeNull();

    resolveSignup({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'ada@example.test',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/library');
    });
  });
});
