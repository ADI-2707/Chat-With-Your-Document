import type { ChangePasswordInput, DeleteAccountInput, UserDto } from '@lens/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsPage from '@/app/(app)/settings/page';
import { THEME_STORAGE_KEY, ThemeProvider } from '@/components/ThemeProvider';
import { ApiError } from '@/lib/api';

const mockPush = vi.fn();
const mockMe = vi.fn<() => Promise<{ user: UserDto }>>();
const mockLogoutAll = vi.fn<() => Promise<void>>();
const mockChangePassword = vi.fn<(input: ChangePasswordInput) => Promise<void>>();
const mockDeleteAccount = vi.fn<(input: DeleteAccountInput) => Promise<void>>();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@/components/ui/Toast', () => ({
  toast: {
    success: (message: string) => mockToastSuccess(message),
    error: (message: string) => mockToastError(message),
  },
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      me: () => mockMe(),
      logoutAll: () => mockLogoutAll(),
    },
    accountApi: {
      changePassword: (input: ChangePasswordInput) => mockChangePassword(input),
      deleteAccount: (input: DeleteAccountInput) => mockDeleteAccount(input),
    },
  };
});

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <SettingsPage />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockMe.mockResolvedValue({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'ada@example.test',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
    });
    mockLogoutAll.mockResolvedValue(undefined);
    mockChangePassword.mockResolvedValue(undefined);
    mockDeleteAccount.mockResolvedValue(undefined);
  });

  it('validates password confirmation mismatch before calling API', async () => {
    renderSettings();

    await screen.findByText('Ada Lovelace');
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'old-strong-password' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new-strong-password' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'different-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    expect(screen.getByText('New passwords do not match.')).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('submits change password request and clears fields on success', async () => {
    renderSettings();

    await screen.findByText('Ada Lovelace');
    const currentInput = screen.getByLabelText('Current password') as HTMLInputElement;
    const newInput = screen.getByLabelText('New password') as HTMLInputElement;
    const confirmInput = screen.getByLabelText('Confirm new password') as HTMLInputElement;

    fireEvent.change(currentInput, { target: { value: 'old-strong-password' } });
    fireEvent.change(newInput, { target: { value: 'new-strong-password' } });
    fireEvent.change(confirmInput, { target: { value: 'new-strong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenCalledWith({
        currentPassword: 'old-strong-password',
        newPassword: 'new-strong-password',
      });
    });

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith(
        'Password updated. Other sessions have been signed out.',
      );
      expect(currentInput.value).toBe('');
      expect(newInput.value).toBe('');
      expect(confirmInput.value).toBe('');
    });
  });

  it('displays server error when current password is incorrect', async () => {
    mockChangePassword.mockRejectedValueOnce(
      new ApiError(400, 'INVALID_PASSWORD', 'Current password is incorrect.'),
    );

    renderSettings();

    await screen.findByText('Ada Lovelace');
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'wrong-password-val' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new-strong-password' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'new-strong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Current password is incorrect.')).toBeInTheDocument();
  });

  it('switches between Light, Dark, and Window themes and persists preference', async () => {
    renderSettings();

    const darkOption = screen.getByRole('radio', { name: /Dark/ });
    const lightOption = screen.getByRole('radio', { name: /Light/ });
    const windowOption = screen.getByRole('radio', { name: /Window/ });

    fireEvent.click(darkOption);
    expect(darkOption).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    fireEvent.click(lightOption);
    expect(lightOption).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    fireEvent.click(windowOption);
    expect(windowOption).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });
});
