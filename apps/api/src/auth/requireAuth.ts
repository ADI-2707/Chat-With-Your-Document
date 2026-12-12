import { ERROR_MESSAGES } from '@lens/shared';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors.js';
import type { RequestWithUser } from '../log.js';
import { findActiveSession, SESSION_COOKIE_NAME } from './sessions.js';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

const requestUsers = new WeakMap<object, AuthUser>();

export function getAuthUser(req: Request): AuthUser {
  const user = requestUsers.get(req);
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', ERROR_MESSAGES.UNAUTHENTICATED);
  }
  return user;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const rawToken =
    typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string' ? req.cookies[SESSION_COOKIE_NAME] : '';

  if (!rawToken) {
    next(new AppError(401, 'UNAUTHENTICATED', ERROR_MESSAGES.UNAUTHENTICATED));
    return;
  }

  const active = await findActiveSession(rawToken);
  if (!active) {
    next(new AppError(401, 'UNAUTHENTICATED', ERROR_MESSAGES.UNAUTHENTICATED));
    return;
  }

  requestUsers.set(req, active.user);
  (req as Request & RequestWithUser).user = active.user;
  next();
}
