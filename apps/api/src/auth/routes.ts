import { createHash } from 'node:crypto';
import {
  ERROR_MESSAGES,
  LoginInputSchema,
  SignupInputSchema,
  type LoginInput,
  type SignupInput,
} from '@lens/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { getDb } from '../db/client.js';
import { users } from '../db/schema.js';
import { AppError } from '../http/errors.js';
import {
  assertNotLocked,
  buildLoginLockTargets,
  buildSignupLockTargets,
  clearSuccessLocks,
  formatLockMessage,
  recordLockFailures,
} from '../http/authLock.js';
import { signupLimiter } from '../http/rateLimits.js';
import { validateBody } from '../http/validate.js';
import { logger } from '../log.js';
import { hashPassword, verifyPasswordOrDummy } from './passwords.js';
import { getAuthUser, requireAuth } from './requireAuth.js';
import {
  clearSessionCookie,
  createSession,
  revokeAllUserSessions,
  revokeSession,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from './sessions.js';

function hashEmailForLog(email: string): string {
  return createHash('sha256').update(email.toLowerCase(), 'utf8').digest('hex').slice(0, 16);
}

function isPgUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const directCode = (err as { code?: unknown }).code;
  if (directCode === '23505') {
    return true;
  }
  const cause = (err as { cause?: unknown }).cause;
  return (
    typeof cause === 'object' && cause !== null && (cause as { code?: unknown }).code === '23505'
  );
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/signup', signupLimiter, validateBody(SignupInputSchema), async (req, res) => {
    const { firstName, lastName, email, password } = req.body as SignupInput;
    const lockTargets = buildSignupLockTargets(req.ip, email);
    await assertNotLocked(lockTargets);

    const passwordHash = await hashPassword(password);
    const db = getDb();

    let created: { id: string; email: string; firstName: string; lastName: string } | undefined;
    try {
      const rows = await db
        .insert(users)
        .values({ email, firstName, lastName, passwordHash })
        .returning({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
        });
      created = rows[0];
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        const retryAfterSeconds = await recordLockFailures(lockTargets);
        if (retryAfterSeconds !== null) {
          throw new AppError(429, 'RATE_LIMITED', formatLockMessage(retryAfterSeconds), {
            retryAfterSeconds,
          });
        }
        throw new AppError(409, 'SIGNUP_FAILED', ERROR_MESSAGES.SIGNUP_FAILED);
      }
      throw err;
    }

    if (!created) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }

    await clearSuccessLocks(lockTargets);
    const token = await createSession({
      userId: created.id,
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    setSessionCookie(res, token);
    res.status(201).json({ user: created });
  });

  router.post('/login', validateBody(LoginInputSchema), async (req, res) => {
    const { email, password } = req.body as LoginInput;
    const lockTargets = buildLoginLockTargets(req.ip, email);
    await assertNotLocked(lockTargets);

    const db = getDb();

    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = rows[0];
    const valid = await verifyPasswordOrDummy(user?.passwordHash ?? null, password);

    if (!user || !valid) {
      logger.warn({ emailHash: hashEmailForLog(email) }, 'Authentication failed');
      const retryAfterSeconds = await recordLockFailures(lockTargets);
      if (retryAfterSeconds !== null) {
        throw new AppError(429, 'RATE_LIMITED', formatLockMessage(retryAfterSeconds), {
          retryAfterSeconds,
        });
      }
      throw new AppError(401, 'INVALID_CREDENTIALS', ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    await clearSuccessLocks(lockTargets);
    const token = await createSession({
      userId: user.id,
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    setSessionCookie(res, token);
    res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  });

  router.post('/logout', requireAuth, async (req, res) => {
    const rawToken =
      typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
        ? req.cookies[SESSION_COOKIE_NAME]
        : '';
    await revokeSession(rawToken);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.post('/logout-all', requireAuth, async (req, res) => {
    const user = getAuthUser(req);
    await revokeAllUserSessions(user.id);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.get('/me', requireAuth, (req, res) => {
    const user = getAuthUser(req);
    res.status(200).json({ user });
  });

  return router;
}
