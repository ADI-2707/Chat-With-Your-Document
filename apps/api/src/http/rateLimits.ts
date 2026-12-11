import { ERROR_MESSAGES, RATE_LIMITS } from '@lens/shared';
import type { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

function rateLimitHandler(_req: Request, res: Response): void {
  res.status(429).json({
    error: {
      code: 'RATE_LIMITED',
      message: ERROR_MESSAGES.RATE_LIMITED,
    },
  });
}

function getUserOrIpKey(req: Request): string {
  const userReq = req as Request & { user?: { id: string } };
  if (userReq.user?.id) {
    return userReq.user.id;
  }
  return ipKeyGenerator(req.ip ?? '127.0.0.1');
}

export const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: RATE_LIMITS.globalPerMinute,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: RATE_LIMITS.signupPerHour,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: RATE_LIMITS.loginPer15Min,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    const rawEmail =
      req.body && typeof req.body === 'object' && 'email' in req.body
        ? String((req.body as { email?: unknown }).email ?? '').toLowerCase()
        : '';
    return `${ipKeyGenerator(req.ip ?? '127.0.0.1')}:${rawEmail}`;
  },
  handler: rateLimitHandler,
});

export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: RATE_LIMITS.uploadPerHour,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: getUserOrIpKey,
  handler: rateLimitHandler,
});

export const askMinuteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: RATE_LIMITS.askPerMinute,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: getUserOrIpKey,
  handler: rateLimitHandler,
});

export const askDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: RATE_LIMITS.askPerDay,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: getUserOrIpKey,
  handler: rateLimitHandler,
});
