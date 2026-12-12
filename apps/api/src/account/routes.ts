import {
  ChangePasswordInputSchema,
  DeleteAccountInputSchema,
  ERROR_MESSAGES,
  type ChangePasswordInput,
  type DeleteAccountInput,
} from '@lens/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { hashPassword, verifyPasswordOrDummy } from '../auth/passwords.js';
import { getAuthUser, requireAuth } from '../auth/requireAuth.js';
import {
  clearSessionCookie,
  createSession,
  revokeAllUserSessions,
  setSessionCookie,
} from '../auth/sessions.js';
import { getDb } from '../db/client.js';
import { users } from '../db/schema.js';
import {
  assertNotLocked,
  buildChangePasswordLockTargets,
  buildDeleteAccountLockTargets,
  clearSuccessLocks,
  formatLockMessage,
  recordLockFailures,
} from '../http/authLock.js';
import { AppError } from '../http/errors.js';
import { validateBody } from '../http/validate.js';

export function createAccountRouter(): Router {
  const router = Router();

  router.post(
    '/password',
    requireAuth,
    validateBody(ChangePasswordInputSchema),
    async (req, res) => {
      const user = getAuthUser(req);
      const { currentPassword, newPassword } = req.body as ChangePasswordInput;
      const lockTargets = buildChangePasswordLockTargets(user.id, req.ip);
      await assertNotLocked(lockTargets);

      if (newPassword.toLowerCase() === user.email.toLowerCase()) {
        throw new AppError(400, 'VALIDATION', 'New password cannot be the same as your email.');
      }

      const db = getDb();
      const rows = await db
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);

      const ok = await verifyPasswordOrDummy(rows[0]?.passwordHash ?? null, currentPassword);
      if (!ok) {
        const retryAfterSeconds = await recordLockFailures(lockTargets);
        if (retryAfterSeconds !== null) {
          throw new AppError(429, 'RATE_LIMITED', formatLockMessage(retryAfterSeconds), {
            retryAfterSeconds,
          });
        }
        throw new AppError(400, 'INVALID_PASSWORD', ERROR_MESSAGES.INVALID_PASSWORD);
      }

      await clearSuccessLocks(lockTargets);
      const nextHash = await hashPassword(newPassword);
      await db.update(users).set({ passwordHash: nextHash }).where(eq(users.id, user.id));
      await revokeAllUserSessions(user.id);
      const newToken = await createSession({
        userId: user.id,
        userAgent: req.get('user-agent'),
        ip: req.ip,
      });
      setSessionCookie(res, newToken);
      res.status(204).end();
    },
  );

  router.delete('/', requireAuth, validateBody(DeleteAccountInputSchema), async (req, res) => {
    const user = getAuthUser(req);
    const { confirmEmail } = req.body as DeleteAccountInput;
    const lockTargets = buildDeleteAccountLockTargets(user.id, req.ip);
    await assertNotLocked(lockTargets);

    if (confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
      const retryAfterSeconds = await recordLockFailures(lockTargets);
      if (retryAfterSeconds !== null) {
        throw new AppError(429, 'RATE_LIMITED', formatLockMessage(retryAfterSeconds), {
          retryAfterSeconds,
        });
      }
      throw new AppError(400, 'EMAIL_MISMATCH', ERROR_MESSAGES.EMAIL_MISMATCH);
    }

    await clearSuccessLocks(lockTargets);
    const db = getDb();
    await db.delete(users).where(eq(users.id, user.id));
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
