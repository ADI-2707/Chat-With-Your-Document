import { createApp } from './app.js';
import { getConfig } from './config.js';
import { closeDb } from './db/client.js';
import { isEmbedderLoaded } from './ingest/embed.js';
import { logger } from './log.js';
import { isRerankerLoaded } from './rag/rerank.js';

const config = getConfig();
const app = createApp({
  getModelStatus: () => ({
    embedderLoaded: isEmbedderLoaded(),
    rerankerLoaded: isRerankerLoaded(),
  }),
});

const server = app.listen(config.API_PORT, () => {
  logger.info({ port: config.API_PORT, env: config.NODE_ENV }, 'API server started');
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down API server');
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
