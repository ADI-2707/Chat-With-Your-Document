import { ERROR_MESSAGES, type ErrorCode } from '@lens/shared';
import type { ErrorRequestHandler, Request } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { logger } from '../log.js';

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: ErrorCode,
    message?: string,
    options?: { retryAfterSeconds?: number },
  ) {
    super(message ?? ERROR_MESSAGES[code]);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

function getRequestId(req: Request): string | undefined {
  const raw = (req as Request & { id?: unknown }).id;
  return typeof raw === 'string' ? raw : undefined;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = getRequestId(req);

  if (err instanceof AppError) {
    if (err.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        requestId,
        ...(err.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: err.retryAfterSeconds }
          : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      error: {
        code: 'VALIDATION',
        message: firstIssue?.message ?? ERROR_MESSAGES.VALIDATION,
        requestId,
      },
    });
    return;
  }

  if (err instanceof MulterError) {
    const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
    res.status(isTooLarge ? 413 : 400).json({
      error: {
        code: isTooLarge ? 'FILE_TOO_LARGE' : 'VALIDATION',
        message: isTooLarge ? ERROR_MESSAGES.FILE_TOO_LARGE : ERROR_MESSAGES.VALIDATION,
        requestId,
      },
    });
    return;
  }

  logger.error(
    {
      requestId,
      errName: err instanceof Error ? err.name : 'UnknownError',
      errStack: err instanceof Error ? err.stack : undefined,
    },
    'Unhandled request error',
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: ERROR_MESSAGES.INTERNAL,
      requestId,
    },
  });
};
