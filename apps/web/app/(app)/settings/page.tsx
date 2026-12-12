'use client';

import { PASSWORD_MIN_LENGTH } from '@lens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useTheme, type ThemePreference } from '@/components/ThemeProvider';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { UiLock } from '@/components/ui/UiLock';
import { formatLockDuration, useLockCountdown } from '@/components/ui/useLockCountdown';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { cn } from '@/lib/cn';
import { accountApi, ApiError, authApi } from '@/lib/api';

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  description: string;
}> = [
  { value: 'light', label: 'Light', description: 'Bright neutral workspace' },
  { value: 'dark', label: 'Dark', description: 'Soft black background' },
  { value: 'system', label: 'Window', description: 'Match system preference' },
];

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const { remainingSeconds, isLockedOut, startCooldown, clearCooldown } = useLockCountdown();
  const passwordLock = useLockCountdown();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
  });

  const logoutAllMutation = useMutation({
    mutationFn: authApi.logoutAll,
    onSuccess: () => {
      queryClient.clear();
      toast.success('Signed out of all devices.');
      router.push('/login');
    },
    onError: () => {
      toast.error('Unable to revoke sessions right now.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: accountApi.deleteAccount,
    onSuccess: () => {
      clearCooldown();
      queryClient.clear();
      toast.success('Account and all data permanently deleted.');
      router.push('/');
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.retryAfterSeconds !== undefined) {
          startCooldown(err.retryAfterSeconds);
          setDeleteError(null);
        } else {
          setDeleteError(err.message);
        }
      } else {
        setDeleteError('Unable to delete account.');
      }
    },
  });

  const passwordMutation = useMutation({
    mutationFn: accountApi.changePassword,
    onSuccess: () => {
      passwordLock.clearCooldown();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordError(null);
      toast.success('Password updated. Other sessions have been signed out.');
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.retryAfterSeconds !== undefined) {
          passwordLock.startCooldown(err.retryAfterSeconds);
          setPasswordError(null);
        } else {
          setPasswordError(err.message);
        }
      } else {
        setPasswordError('Unable to update password.');
      }
    },
  });

  function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (passwordLock.isLockedOut) {
      return;
    }
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setPasswordError(`New password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from your current password.');
      return;
    }
    setPasswordError(null);
    passwordMutation.mutate({ currentPassword, newPassword });
  }

  function handleDeleteSubmit(event: FormEvent) {
    event.preventDefault();
    if (isLockedOut) {
      return;
    }
    setDeleteError(null);
    deleteMutation.mutate({ confirmEmail });
  }

  const activePasswordError = passwordLock.isLockedOut
    ? `Too many failed attempts. Try again in ${formatLockDuration(passwordLock.remainingSeconds)}.`
    : passwordError;

  const activeDeleteError = isLockedOut
    ? `Too many failed attempts. Try again in ${formatLockDuration(remainingSeconds)}.`
    : deleteError;

  const user = meQuery.data?.user;
  const fullName = [user?.firstName?.trim(), user?.lastName?.trim()].filter(Boolean).join(' ');

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-(--gutter-mobile) py-6 sm:px-(--gutter-tablet) sm:py-8 lg:px-(--gutter-desktop)">
      <div>
        <h1 className="text-[length:var(--text-h1)] font-semibold text-(--color-text)">Settings</h1>
        <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
          Manage your profile, active sessions, and account data.
        </p>
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">Profile</h2>
          {meQuery.isLoading ? (
            <div className="mt-3 flex items-center gap-3">
              <Skeleton variant="circle" className="h-11 w-11" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-52" />
              </div>
            </div>
          ) : user ? (
            <div className="mt-3 flex flex-wrap items-center gap-3.5">
              <UserAvatar
                firstName={user.firstName}
                lastName={user.lastName}
                email={user.email}
                size="lg"
              />
              <div className="min-w-0">
                {fullName ? (
                  <p className="truncate text-[length:var(--text-body)] font-semibold text-(--color-text)">
                    {fullName}
                  </p>
                ) : null}
                <p className="truncate font-mono text-[length:var(--text-small)] text-(--color-text-secondary)">
                  {user.email}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="border-t border-(--color-border) pt-4">
          <UiLock locked={logoutAllMutation.isPending}>
            <h3 className="text-[length:var(--text-body)] font-medium text-(--color-text)">
              Active sessions
            </h3>
            <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
              Revoke every active session token across all browsers and devices.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              loading={logoutAllMutation.isPending}
              onClick={() => logoutAllMutation.mutate()}
            >
              Sign out of all devices
            </Button>
          </UiLock>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">
            Appearance
          </h2>
          <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
            Choose how Lens Docs looks on this device.
          </p>
        </div>

        <div role="radiogroup" aria-label="Theme" className="grid gap-2.5 sm:grid-cols-3">
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(option.value)}
                className={cn(
                  'rounded-(--radius-md) border px-3.5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)',
                  active
                    ? 'border-(--color-brand) bg-(--color-brand-soft)'
                    : 'border-(--color-border) bg-(--color-surface-subtle) hover:bg-(--color-surface-muted)',
                )}
              >
                <span
                  className={cn(
                    'block text-[length:var(--text-small)] font-semibold',
                    active ? 'text-(--color-brand-text)' : 'text-(--color-text)',
                  )}
                >
                  {option.label}
                </span>
                <span className="mt-0.5 block text-[length:var(--text-micro)] text-(--color-text-secondary)">
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-text)">
            Change password
          </h2>
          <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
            Update your password. This signs out all other active sessions.
          </p>
        </div>

        <UiLock locked={passwordMutation.isPending || passwordLock.isLockedOut}>
          <form onSubmit={handlePasswordSubmit} className="space-y-3.5 max-w-md">
            <Input
              id="current-password"
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              id="new-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
              required
            />
            <Input
              id="confirm-new-password"
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              error={activePasswordError ?? undefined}
              required
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={passwordMutation.isPending}
              disabled={passwordLock.isLockedOut}
            >
              {passwordLock.isLockedOut
                ? `Locked (${formatLockDuration(passwordLock.remainingSeconds)})`
                : 'Update password'}
            </Button>
          </form>
        </UiLock>
      </Card>

      <Card className="space-y-3 border-(--color-danger-soft)">
        <h2 className="text-[length:var(--text-h3)] font-medium text-(--color-danger)">
          Delete account
        </h2>
        <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
          Permanently remove your account, uploaded files, versions, embeddings, conversations, and
          citations in a single transaction. This cannot be undone.
        </p>
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            setDeleteError(null);
            setConfirmEmail('');
            setDeleteOpen(true);
          }}
        >
          Delete account
        </Button>
      </Card>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!deleteMutation.isPending) {
            setDeleteOpen(false);
          }
        }}
        title="Confirm account deletion"
      >
        <UiLock locked={deleteMutation.isPending} showOverlay label="Deleting account…">
          <form onSubmit={handleDeleteSubmit} className="space-y-4">
            <p className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              Type your account email{' '}
              <span className="font-mono text-(--color-text)">{user?.email}</span> to confirm
              permanent deletion.
            </p>
            <UiLock locked={isLockedOut}>
              <Input
                label="Confirm email"
                type="email"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                error={activeDeleteError ?? undefined}
                required
              />
            </UiLock>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                loading={deleteMutation.isPending}
                disabled={isLockedOut}
              >
                {isLockedOut
                  ? `Locked (${formatLockDuration(remainingSeconds)})`
                  : 'Permanently delete'}
              </Button>
            </div>
          </form>
        </UiLock>
      </Dialog>
    </div>
  );
}
