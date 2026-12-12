'use client';

import { LoginInputSchema } from '@lens/shared';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { UiLock } from '@/components/ui/UiLock';
import { formatLockDuration, useLockCountdown } from '@/components/ui/useLockCountdown';
import { ApiError, authApi } from '@/lib/api';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { remainingSeconds, isLockedOut, startCooldown, clearCooldown } = useLockCountdown();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isLockedOut) {
      return;
    }
    setFormError(null);
    setFieldErrors({});

    const parsed = LoginInputSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'email') {
          nextErrors.email = issue.message;
        }
        if (issue.path[0] === 'password') {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const data = await authApi.login(parsed.data);
      clearCooldown();
      queryClient.setQueryData(['me'], data);
      const nextParam = searchParams.get('next');
      const safeTarget =
        nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
          ? nextParam
          : '/library';
      router.push(safeTarget);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.retryAfterSeconds !== undefined) {
          startCooldown(err.retryAfterSeconds);
          setFormError(null);
        } else {
          setFormError(err.message);
        }
      } else {
        toast.error('Unable to sign in right now.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const activeError = isLockedOut
    ? `Too many failed attempts. Try again in ${formatLockDuration(remainingSeconds)}.`
    : formError;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-(--color-bg) px-(--gutter-mobile) py-8 sm:px-(--gutter-tablet) sm:py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h2)] font-semibold tracking-tight text-(--color-text)">
              Lens Docs
            </span>
            <span className="text-[length:var(--text-small)] text-(--color-text-secondary)">
              by ViralLens
            </span>
          </Link>
          <h1 className="mt-4 text-[length:var(--text-h1)] font-semibold text-(--color-text)">
            Sign in
          </h1>
          <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
            Access your private document library and chat history.
          </p>
        </div>

        <Card className="p-5 sm:p-6">
          {activeError ? (
            <div
              role="alert"
              className="mb-4 rounded-(--radius-md) bg-(--color-danger-soft) px-3 py-2 text-[length:var(--text-small)] text-(--color-danger)"
            >
              {activeError}
            </div>
          ) : null}
          <UiLock locked={submitting || isLockedOut}>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
              />

              <Input
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
              />

              <Button type="submit" loading={submitting} disabled={isLockedOut} className="w-full">
                {isLockedOut ? `Locked (${formatLockDuration(remainingSeconds)})` : 'Sign in'}
              </Button>
            </form>
          </UiLock>
        </Card>

        <p className="text-center text-[length:var(--text-small)] text-(--color-text-secondary)">
          New to Lens Docs?{' '}
          <Link href="/signup" className="font-medium text-(--color-brand-text) hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-(--color-bg)" />}>
      <LoginForm />
    </Suspense>
  );
}
