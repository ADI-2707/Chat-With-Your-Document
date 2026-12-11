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
import { ApiError, authApi } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = SignupInputSchema.safeParse({ email, password });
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
      const data = await authApi.signup(parsed.data);
      queryClient.setQueryData(['me'], data);
      toast.success('Account created.');
      router.push('/library');
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        toast.error('Unable to create account right now.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[--color-bg] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-[length:var(--text-h2)] font-semibold tracking-tight text-[--color-text]">
              Lens Docs
            </span>
            <span className="text-[length:var(--text-small)] text-[--color-text-secondary]">
              by ViralLens
            </span>
          </Link>
          <h1 className="mt-4 text-[length:var(--text-h1)] font-semibold text-[--color-text]">
            Create your account
          </h1>
          <p className="mt-1 text-[length:var(--text-small)] text-[--color-text-secondary]">
            Your documents stay isolated to your account.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {formError ? (
              <div
                role="alert"
                className="rounded-[--radius-md] bg-[--color-danger-soft] px-3 py-2 text-[length:var(--text-small)] text-[--color-danger]"
              >
                {formError}
              </div>
            ) : null}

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
              autoComplete="new-password"
              hint={`Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. Cannot match your email.`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
            />

            <Button type="submit" loading={submitting} className="w-full">
              Create account
            </Button>
          </form>
        </Card>

        <p className="text-center text-[length:var(--text-small)] text-[--color-text-secondary]">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-[--color-brand-text] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
