import { purgeExpiredSessions } from './auth/sessions.js';
import { getConfig } from './config.js';
import { closeDb } from './db/client.js';
import {
  claimNextJob,
  completeJob,
  failJob,
  purgeOldDoneJobs,
  reapStaleJobs,
  type ClaimedJob,
} from './ingest/jobs.js';
import { logger } from './log.js';

export type JobProcessor = (job: ClaimedJob) => Promise<void>;

const defaultProcessor: JobProcessor = async (job) => {
  logger.info({ jobId: job.id, versionId: job.versionId }, 'Job claimed (pipeline pending)');
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runWorkerCycle(processor: JobProcessor): Promise<boolean> {
  const job = await claimNextJob();
  if (!job) {
    return false;
  }

  try {
    await processor(job);
    await completeJob(job.id);
  } catch (err) {
    const errorCode =
      err instanceof Error && err.message.startsWith('INGEST_CODE:')
        ? err.message.slice('INGEST_CODE:'.length)
        : 'PARSE_FAILED';
    logger.error({ jobId: job.id, versionId: job.versionId, errorCode }, 'Ingestion job failed');
    await failJob(job, errorCode);
  }
  return true;
}

async function startWorker(): Promise<void> {
  getConfig();
  let running = true;
  let lastReapAt = 0;
  let lastHourlyCleanupAt = 0;

  const stop = (signal: string) => {
    logger.info({ signal }, 'Stopping ingestion worker');
    running = false;
  };

  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));

  logger.info('Ingestion worker started');

  while (running) {
    const now = Date.now();
    if (now - lastReapAt >= 60_000) {
      lastReapAt = now;
      const reaped = await reapStaleJobs();
      if (reaped > 0) {
        logger.warn({ reaped }, 'Reaped stale running jobs');
      }
    }

    if (now - lastHourlyCleanupAt >= 3_600_000) {
      lastHourlyCleanupAt = now;
      const sessionsPurged = await purgeExpiredSessions();
      const jobsPurged = await purgeOldDoneJobs();
      if (sessionsPurged > 0 || jobsPurged > 0) {
        logger.info({ sessionsPurged, jobsPurged }, 'Hourly cleanup completed');
      }
    }

    const processed = await runWorkerCycle(defaultProcessor);
    if (!processed && running) {
      await sleep(1000);
    }
  }

  await closeDb();
  process.exit(0);
}

const isEntrypoint =
  (typeof process.argv[1] === 'string' && process.argv[1].endsWith('worker.ts')) ||
  (typeof process.argv[1] === 'string' && process.argv[1].endsWith('worker.js'));

if (isEntrypoint) {
  void startWorker();
}
