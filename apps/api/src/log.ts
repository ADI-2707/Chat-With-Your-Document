import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import pino from 'pino';
import { pinoHttp } from 'pino-http';

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'req.body',
      'res.headers["set-cookie"]',
    ],
    remove: true,
  },
});

export type RequestWithUser = IncomingMessage & {
  user?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
};

export const httpLogger = pinoHttp({
  logger,
  genReqId: () => randomUUID(),
  customProps: (req: RequestWithUser, _res: ServerResponse) => ({
    requestId: req.id,
    userId: req.user?.id,
  }),
});
