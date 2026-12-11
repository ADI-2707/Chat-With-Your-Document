import { DeleteAccountInputSchema, ERROR_MESSAGES, type DeleteAccountInput } from '@lens/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { getAuthUser, requireAuth } from '../auth/requireAuth.js';
import { clearSessionCookie } from '../auth/sessions.js';
import { getDb } from '../db/client.js';
import { users } from '../db/schema.js';
import { AppError } from '../http/errors.js';
import { validateBody } from '../http/validate.js';

export function createAccountRouter(): Router {
  const router = Router();

  router.delete('/', requireAuth, validateBody(DeleteAccountInputSchema), async (req, res) => {
    const user = getAuthUser(req);
    const { confirmEmail } = req.body as DeleteAccountInput;

    if (confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
      throw new AppError(400, 'EMAIL_MISMATCH', ERROR_MESSAGES.EMAIL_MISMATCH);
    }

    const db = getDb();
    await db.delete(users).where(eq(users.id, user.id));
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
