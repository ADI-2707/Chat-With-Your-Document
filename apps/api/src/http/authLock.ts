import { createHash } from 'node:crypto';
import { AUTH_LOCK_POLICIES, type AuthLockPolicy } from '@lens/shared';
import { inArray, lt } from 'drizzle-orm';
import { ipKeyGenerator } from 'express-rate-limit';
import { getAppPool, getDb } from '../db/client.js';
import { authRateLimits } from '../db/schema.js';
import { logger } from '../log.js';
import { AppError } from './errors.js';

export interface LockTarget {
  key: string;
  scope: string;
  policy: AuthLockPolicy;
  resetOnSuccess: boolean;
}

interface UpsertLockRow {
  locked_until: Date | string | null;
  fail_count: number;
}

function normalizeIp(rawIp: string | undefined): string {
  const trimmed = (rawIp ?? '127.0.0.1').trim();
  const unwrapped = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  return ipKeyGenerator(unwrapped || '127.0.0.1', 64);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashKey(scope: string, raw: string): string {
  const digest = createHash('sha256').update(raw, 'utf8').digest('hex');
  return `${scope}:${digest}`;
}

export function formatLockMessage(seconds: number): string {
  if (seconds < 60) {
    return `Too many failed attempts. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `Too many failed attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}

export function buildLoginLockTargets(ip: string | undefined, email: string): LockTarget[] {
  const ipKey = normalizeIp(ip);
  const emailKey = normalizeEmail(email);
  return [
    {
      key: hashKey('login:ip_account', `${ipKey}:${emailKey}`),
      scope: 'login:ip_account',
      policy: AUTH_LOCK_POLICIES.loginIpAccount,
      resetOnSuccess: true,
    },
    {
      key: hashKey('login:account', emailKey),
      scope: 'login:account',
      policy: AUTH_LOCK_POLICIES.loginAccount,
      resetOnSuccess: true,
    },
    {
      key: hashKey('login:ip', ipKey),
      scope: 'login:ip',
      policy: AUTH_LOCK_POLICIES.loginIp,
      resetOnSuccess: false,
    },
  ];
}

export function buildSignupLockTargets(ip: string | undefined, email: string): LockTarget[] {
  const ipKey = normalizeIp(ip);
  const emailKey = normalizeEmail(email);
  return [
    {
      key: hashKey('signup:ip_account', `${ipKey}:${emailKey}`),
      scope: 'signup:ip_account',
      policy: AUTH_LOCK_POLICIES.signupIpAccount,
      resetOnSuccess: true,
    },
    {
      key: hashKey('signup:ip', ipKey),
      scope: 'signup:ip',
      policy: AUTH_LOCK_POLICIES.signupIp,
      resetOnSuccess: false,
    },
  ];
}

export function buildDeleteAccountLockTargets(
  userId: string,
  ip: string | undefined,
): LockTarget[] {
  const ipKey = normalizeIp(ip);
  return [
    {
      key: hashKey('delete_account:user', userId),
      scope: 'delete_account:user',
      policy: AUTH_LOCK_POLICIES.deleteAccountUser,
      resetOnSuccess: true,
    },
    {
      key: hashKey('delete_account:ip', ipKey),
      scope: 'delete_account:ip',
      policy: AUTH_LOCK_POLICIES.deleteAccountIp,
      resetOnSuccess: false,
    },
  ];
}

export function buildChangePasswordLockTargets(
  userId: string,
  ip: string | undefined,
): LockTarget[] {
  const ipKey = normalizeIp(ip);
  return [
    {
      key: hashKey('change_password:user', userId),
      scope: 'change_password:user',
      policy: AUTH_LOCK_POLICIES.changePasswordUser,
      resetOnSuccess: true,
    },
    {
      key: hashKey('change_password:ip', ipKey),
      scope: 'change_password:ip',
      policy: AUTH_LOCK_POLICIES.changePasswordIp,
      resetOnSuccess: false,
    },
  ];
}

export async function assertNotLocked(targets: LockTarget[]): Promise<void> {
  if (targets.length === 0) {
    return;
  }
  const db = getDb();
  const keys = targets.map((t) => t.key);
  const rows = await db
    .select({
      key: authRateLimits.key,
      scope: authRateLimits.scope,
      lockedUntil: authRateLimits.lockedUntil,
    })
    .from(authRateLimits)
    .where(inArray(authRateLimits.key, keys));

  const nowMs = Date.now();
  let maxRetrySeconds = 0;
  const activeScopes: string[] = [];

  for (const row of rows) {
    if (!row.lockedUntil) {
      continue;
    }
    const lockedMs = row.lockedUntil.getTime();
    if (lockedMs > nowMs) {
      activeScopes.push(row.scope);
      const retrySeconds = Math.max(1, Math.ceil((lockedMs - nowMs) / 1000));
      if (retrySeconds > maxRetrySeconds) {
        maxRetrySeconds = retrySeconds;
      }
    }
  }

  if (maxRetrySeconds > 0) {
    logger.warn(
      { scopes: activeScopes, retryAfterSeconds: maxRetrySeconds },
      'Blocked by incremental auth lock',
    );
    throw new AppError(429, 'RATE_LIMITED', formatLockMessage(maxRetrySeconds), {
      retryAfterSeconds: maxRetrySeconds,
    });
  }
}

export async function recordLockFailures(targets: LockTarget[]): Promise<number | null> {
  if (targets.length === 0) {
    return null;
  }

  const orderedTargets = [...targets].sort((a, b) => a.key.localeCompare(b.key));
  const pool = getAppPool();
  const client = await pool.connect();

  let maxRetrySeconds = 0;
  const triggeredScopes: Array<{ scope: string; failCount: number }> = [];

  try {
    await client.query('BEGIN');
    const now = new Date();
    const nowMs = now.getTime();

    for (const target of orderedTargets) {
      const result = await client.query<UpsertLockRow>(
        `
        INSERT INTO auth_rate_limits (key, scope, fail_count, locked_until, last_failed_at, expires_at)
        VALUES (
          $1,
          $2,
          1,
          CASE
            WHEN 1 > $3 THEN $6::timestamptz + (($5::int[])[1] * interval '1 second')
            ELSE NULL
          END,
          $6::timestamptz,
          GREATEST(
            $6::timestamptz + ($4 * interval '1 second'),
            CASE
              WHEN 1 > $3 THEN $6::timestamptz + (($5::int[])[1] * interval '1 second')
              ELSE $6::timestamptz
            END
          )
        )
        ON CONFLICT (key) DO UPDATE SET
          scope = EXCLUDED.scope,
          fail_count = CASE
            WHEN auth_rate_limits.last_failed_at < $6::timestamptz - ($4 * interval '1 second') THEN 1
            ELSE auth_rate_limits.fail_count + 1
          END,
          locked_until = CASE
            WHEN (
              CASE
                WHEN auth_rate_limits.last_failed_at < $6::timestamptz - ($4 * interval '1 second') THEN 1
                ELSE auth_rate_limits.fail_count + 1
              END
            ) > $3 THEN GREATEST(
              COALESCE(auth_rate_limits.locked_until, $6::timestamptz),
              $6::timestamptz + (
                ($5::int[])[
                  LEAST(
                    (
                      CASE
                        WHEN auth_rate_limits.last_failed_at < $6::timestamptz - ($4 * interval '1 second') THEN 1
                        ELSE auth_rate_limits.fail_count + 1
                      END
                    ) - $3,
                    array_length($5::int[], 1)
                  )
                ] * interval '1 second'
              )
            )
            ELSE NULL
          END,
          last_failed_at = $6::timestamptz,
          expires_at = GREATEST(
            $6::timestamptz + ($4 * interval '1 second'),
            CASE
              WHEN (
                CASE
                  WHEN auth_rate_limits.last_failed_at < $6::timestamptz - ($4 * interval '1 second') THEN 1
                  ELSE auth_rate_limits.fail_count + 1
                END
              ) > $3 THEN GREATEST(
                COALESCE(auth_rate_limits.locked_until, $6::timestamptz),
                $6::timestamptz + (
                  ($5::int[])[
                    LEAST(
                      (
                        CASE
                          WHEN auth_rate_limits.last_failed_at < $6::timestamptz - ($4 * interval '1 second') THEN 1
                          ELSE auth_rate_limits.fail_count + 1
                        END
                      ) - $3,
                      array_length($5::int[], 1)
                    )
                  ] * interval '1 second'
                )
              )
              ELSE $6::timestamptz
            END
          )
        RETURNING fail_count, locked_until
        `,
        [
          target.key,
          target.scope,
          target.policy.freeAttempts,
          target.policy.decaySeconds,
          [...target.policy.lockSeconds],
          now,
        ],
      );

      const row = result.rows[0];
      if (!row?.locked_until) {
        continue;
      }
      const lockedDate =
        row.locked_until instanceof Date ? row.locked_until : new Date(row.locked_until);
      const lockedMs = lockedDate.getTime();
      if (lockedMs > nowMs) {
        const retrySeconds = Math.max(1, Math.ceil((lockedMs - nowMs) / 1000));
        triggeredScopes.push({ scope: target.scope, failCount: row.fail_count });
        if (retrySeconds > maxRetrySeconds) {
          maxRetrySeconds = retrySeconds;
        }
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (Math.random() < 0.05) {
    const db = getDb();
    await db
      .delete(authRateLimits)
      .where(lt(authRateLimits.expiresAt, new Date()))
      .catch(() => {});
  }

  if (maxRetrySeconds > 0) {
    logger.warn(
      { triggeredScopes, retryAfterSeconds: maxRetrySeconds },
      'Incremental auth lock triggered',
    );
    return maxRetrySeconds;
  }

  return null;
}

export async function clearSuccessLocks(targets: LockTarget[]): Promise<void> {
  const resetKeys = targets.filter((t) => t.resetOnSuccess).map((t) => t.key);
  if (resetKeys.length === 0) {
    return;
  }
  const db = getDb();
  await db.delete(authRateLimits).where(inArray(authRateLimits.key, resetKeys));
}
