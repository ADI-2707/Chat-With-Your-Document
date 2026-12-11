import { ERROR_MESSAGES } from '@lens/shared';
import type { NextFunction, Request, Response } from 'express';
import { getConfig } from '../config.js';
import { AppError } from './errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function originCheck(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const expectedOrigin = new URL(getConfig().WEB_ORIGIN).origin;
  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');

  let requestOrigin: string | null = null;
  if (originHeader) {
    try {
      requestOrigin = new URL(originHeader).origin;
    } catch {
      requestOrigin = null;
    }
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (requestOrigin !== expectedOrigin) {
    next(new AppError(403, 'BAD_ORIGIN', ERROR_MESSAGES.BAD_ORIGIN));
    return;
  }

  next();
}
