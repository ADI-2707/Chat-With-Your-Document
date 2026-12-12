'use client';

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, SignupInputSchema } from '@lens/shared';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { UiLock } from '@/components/ui/UiLock';
import { formatLockDuration, useLockCountdown } from '@/components/ui/useLockCountdown';
import { ApiError, authApi } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    lastName?: string;
    email?: string;
    password?: string;
  }>({});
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

    const parsed = SignupInputSchema.safeParse({ firstName, lastName, email, password });
    if (!parsed.success) {
      const nextErrors: {
        firstName?: string;
        lastName?: string;
        email?: string;
        password?: string;
      } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'firstName') {
          nextErrors.firstName = issue.message;
        }
        if (field === 'lastName') {
          nextErrors.lastName = issue.message;
        }
        if (field === 'email') {
          nextErrors.email = issue.message;
        }
        if (field === 'password') {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const data = await authApi.signup(parsed.data);
      clearCooldown();
      queryClient.setQueryData(['me'], data);
      toast.success('Account created.');
      router.push('/library');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.retryAfterSeconds !== undefined) {
          startCooldown(err.retryAfterSeconds);
          setFormError(null);
        } else {
          setFormError(err.message);
        }
      } else {
        toast.error('Unable to create account right now.');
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
            Create your account
          </h1>
          <p className="mt-1 text-[length:var(--text-small)] text-(--color-text-secondary)">
            Your documents stay isolated to your account.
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="First name"
                  name="firstName"
                  type="text"
                  autoComplete="given-name"
                  placeholder="Ada"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  error={fieldErrors.firstName}
                  required
                />

                <Input
                  label="Last name"
                  name="lastName"
                  type="text"
                  autoComplete="family-name"
                  placeholder="Lovelace"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  error={fieldErrors.lastName}
                  required
                />
              </div>

              <Input
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
                required
              />

              <Input
                label="Password"
                name="password"
                type="password"
                autoComplete="new-password"
                hint={`Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. Cannot match your email.`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                required
              />

              <Button type="submit" loading={submitting} disabled={isLockedOut} className="w-full">
                {isLockedOut
                  ? `Locked (${formatLockDuration(remainingSeconds)})`
                  : 'Create account'}
              </Button>
            </form>
          </UiLock>
        </Card>

        <p className="text-center text-[length:var(--text-small)] text-(--color-text-secondary)">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-(--color-brand-text) hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
