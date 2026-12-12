import { createApp } from './app.js';
import { getConfig } from './config.js';
import { closeDb } from './db/client.js';
import { isEmbedderLoaded } from './ingest/embed.js';
import { logger } from './log.js';
import { isRerankerLoaded } from './rag/rerank.js';
import { startWorkerLoop } from './worker.js';

const config = getConfig();
const port = config.PORT ?? config.API_PORT;
const app = createApp({
  getModelStatus: () => ({
    embedderLoaded: isEmbedderLoaded(),
    rerankerLoaded: isRerankerLoaded(),
  }),
});

const stopWorker = config.RUN_EMBEDDED_WORKER ? startWorkerLoop() : null;

const server = app.listen(port, () => {
  logger.info(
    { port, env: config.NODE_ENV, embeddedWorker: config.RUN_EMBEDDED_WORKER },
    'API server started',
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down API server');
  stopWorker?.();
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
