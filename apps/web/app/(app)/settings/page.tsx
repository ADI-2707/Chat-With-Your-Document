'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { accountApi, ApiError, authApi } from '@/lib/api';

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
      queryClient.clear();
      toast.success('Account and all data permanently deleted.');
      router.push('/');
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setDeleteError(err.message);
      } else {
        setDeleteError('Unable to delete account.');
      }
    },
  });

  function handleDeleteSubmit(event: FormEvent) {
    event.preventDefault();
    setDeleteError(null);
    deleteMutation.mutate({ confirmEmail });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <div>
        <SectionLabel number="01" label="Account" />
        <h1 className="mt-1 text-[length:var(--text-h1)] font-semibold text-[--color-text]">
          Settings
        </h1>
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-[length:var(--text-h3)] font-medium text-[--color-text]">Profile</h2>
          <p className="mt-1 text-[length:var(--text-small)] text-[--color-text-secondary]">
            Signed in as{' '}
            <span className="font-mono text-[--color-text]">
              {meQuery.data?.user.email ?? 'Loading...'}
            </span>
          </p>
        </div>

        <div className="border-t border-[--color-border] pt-4">
          <h3 className="text-[length:var(--text-body)] font-medium text-[--color-text]">
            Active sessions
          </h3>
          <p className="mt-1 text-[length:var(--text-small)] text-[--color-text-secondary]">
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
        </div>
      </Card>

      <Card className="border-[--color-danger-soft] space-y-3">
        <h2 className="text-[length:var(--text-h3)] font-medium text-[--color-danger]">
          Delete account
        </h2>
        <p className="text-[length:var(--text-small)] text-[--color-text-secondary]">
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
        onClose={() => setDeleteOpen(false)}
        title="Confirm account deletion"
      >
        <form onSubmit={handleDeleteSubmit} className="space-y-4">
          <p className="text-[length:var(--text-small)] text-[--color-text-secondary]">
            Type your account email{' '}
            <span className="font-mono text-[--color-text]">{meQuery.data?.user.email}</span> to
            confirm permanent deletion.
          </p>
          <Input
            label="Confirm email"
            type="email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            error={deleteError ?? undefined}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={deleteMutation.isPending}>
              Permanently delete
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
