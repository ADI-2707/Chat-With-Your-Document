import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createAccountRouter } from './account/routes.js';
import { createAuthRouter } from './auth/routes.js';
import { createConversationsRouter } from './chat/routes.js';
import { getAppPool } from './db/client.js';
import { createDocumentsRouter } from './documents/routes.js';
import { errorHandler } from './http/errors.js';
import { originCheck } from './http/originCheck.js';
import { globalLimiter } from './http/rateLimits.js';
import { httpLogger } from './log.js';

export interface AppDependencies {
  getModelStatus?: () => { embedderLoaded: boolean; rerankerLoaded: boolean };
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(httpLogger);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(globalLimiter);
  app.use(originCheck);

  app.get('/ping', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/health', async (_req, res) => {
    let dbOk = false;
    try {
      await getAppPool().query('SELECT 1');
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const models = deps.getModelStatus?.() ?? {
      embedderLoaded: false,
      rerankerLoaded: false,
    };

    res.status(dbOk ? 200 : 503).json({
      ok: dbOk,
      db: dbOk,
      models,
    });
  });

  app.use('/auth', createAuthRouter());
  app.use('/documents', createDocumentsRouter());
  app.use(
    '/conversations',
    createConversationsRouter({
      llmBaseUrlOverride: deps.llmBaseUrlOverride,
      llmApiKeyOverride: deps.llmApiKeyOverride,
    }),
  );
  app.use('/account', createAccountRouter());

  app.use(errorHandler);

  return app;
}
