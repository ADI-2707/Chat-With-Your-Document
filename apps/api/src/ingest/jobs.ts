import { and, eq, lt, sql } from 'drizzle-orm';
import { getAppPool, getDb, withUser } from '../db/client.js';
import { documentVersions, jobs } from '../db/schema.js';

export interface ClaimedJob {
  id: number;
  userId: string;
  versionId: string;
  status: string;
  attempts: number;
}

interface RawJobRow {
  id: string | number;
  user_id: string;
  version_id: string;
  status: string;
  attempts: number;
}

export async function claimNextJob(): Promise<ClaimedJob | null> {
  const pool = getAppPool();
  const res = await pool.query<RawJobRow>(`
    UPDATE jobs
    SET status = 'running', locked_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued' AND run_after <= now()
      ORDER BY id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, user_id, version_id, status, attempts
  `);

  const row = res.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    userId: row.user_id,
    versionId: row.version_id,
    status: row.status,
    attempts: row.attempts,
  };
}

export async function completeJob(jobId: number, note?: string): Promise<void> {
  const db = getDb();
  await db
    .update(jobs)
    .set({
      status: 'done',
      lockedAt: null,
      lastError: note ?? null,
    })
    .where(eq(jobs.id, jobId));
}

const PERMANENT_ERRORS = new Set([
  'PDF_ENCRYPTED',
  'PDF_CORRUPT',
  'TOO_MANY_PAGES',
  'SCANNED_PDF',
  'EMPTY_DOCUMENT',
]);

export async function failJob(job: ClaimedJob, errorCode: string): Promise<void> {
  const db = getDb();
  if (!PERMANENT_ERRORS.has(errorCode) && job.attempts < 3) {
    const delaySeconds = 30 * job.attempts;
    await db
      .update(jobs)
      .set({
        status: 'queued',
        lockedAt: null,
        lastError: errorCode,
        runAfter: sql`now() + (${delaySeconds} * interval '1 second')`,
      })
      .where(eq(jobs.id, job.id));
    return;
  }

  await db
    .update(jobs)
    .set({
      status: 'failed',
      lockedAt: null,
      lastError: errorCode,
    })
    .where(eq(jobs.id, job.id));

  await withUser(job.userId, async (tx) => {
    await tx
      .update(documentVersions)
      .set({
        status: 'failed',
        errorCode,
      })
      .where(and(eq(documentVersions.id, job.versionId), eq(documentVersions.userId, job.userId)));
  });
}

export async function reapStaleJobs(): Promise<number> {
  const db = getDb();
  const reaped = await db
    .update(jobs)
    .set({
      status: 'queued',
      lockedAt: null,
    })
    .where(and(eq(jobs.status, 'running'), lt(jobs.lockedAt, sql`now() - interval '10 minutes'`)))
    .returning({ id: jobs.id });
  return reaped.length;
}

export async function purgeOldDoneJobs(): Promise<number> {
  const db = getDb();
  const deleted = await db
    .delete(jobs)
    .where(and(eq(jobs.status, 'done'), lt(jobs.createdAt, sql`now() - interval '1 day'`)))
    .returning({ id: jobs.id });
  return deleted.length;
}
