import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { chunks, documentSummaries, documentVersions, documents } from '../src/db/schema.js';
import { processIngestionJob } from '../src/ingest/pipeline.js';
import { saveCachedVersionSummary } from '../src/rag/summarize.js';
import { runWorkerCycle } from '../src/worker.js';
import { FIXTURES_OUT_DIR, generateAllFixtures } from './fixtures/generate.js';
import { cleanupTestConnections, deleteTestUsers, withUser } from './helpers.js';

function extractCookie(headers: string[] | string | undefined): string {
  const list = Array.isArray(headers) ? headers : headers ? [headers] : [];
  const raw = list.find((c) => c.startsWith('lens_session='));
  if (!raw) {
    throw new Error('Missing lens_session cookie');
  }
  return raw.split(';')[0] ?? '';
}

describe('Atomic document versioning and ingestion pipeline', () => {
  const app = createApp();
  const origin = getConfig().WEB_ORIGIN;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    await generateAllFixtures();
  });

  afterAll(async () => {
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  it('keeps v1 active until v2 is ready, then atomically switches and purges v1 chunks and bytes', async () => {
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.2.0.1')
      .send({
        firstName: 'Version',
        lastName: 'Tester',
        email: `version-${Date.now()}@example.test`,
        password: 'versioning-password-123',
      });
    expect(signup.status).toBe(201);
    const userId = signup.body.user.id as string;
    createdUserIds.push(userId);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const v1Bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v1.pdf'));
    const v2Bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v2.pdf'));

    const up1 = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', v1Bytes, 'policy_v1.pdf');
    expect(up1.status).toBe(202);
    const docId = up1.body.documentId as string;
    const v1Id = up1.body.versionId as string;

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const activeV1Chunks = await withUser(userId, async (tx) => {
      return tx
        .select({ content: chunks.content, versionId: chunks.versionId })
        .from(chunks)
        .innerJoin(documents, eq(documents.currentVersionId, chunks.versionId))
        .where(eq(documents.id, docId));
    });
    expect(activeV1Chunks.length).toBeGreaterThan(0);
    expect(activeV1Chunks.some((c) => c.content.includes('| Full-time | 20 |'))).toBe(true);

    await saveCachedVersionSummary({
      userId,
      documentId: docId,
      versionId: v1Id,
      coverageMode: 'full',
      chunkCount: activeV1Chunks.length,
      content: 'Cached v1 summary [S1].',
      citations: [],
    });

    const decision = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', v2Bytes, 'policy_v2.pdf');
    expect(decision.status).toBe(200);
    expect(decision.body.needsDecision).toBe(true);

    const up2 = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'new_version')
      .field('documentId', docId)
      .attach('file', v2Bytes, 'policy_v2.pdf');
    expect(up2.status).toBe(202);
    const v2Id = up2.body.versionId as string;

    const duringV2 = await withUser(userId, async (tx) => {
      const [doc] = await tx.select().from(documents).where(eq(documents.id, docId));
      return doc?.currentVersionId;
    });
    expect(duringV2).toBe(v1Id);

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const postSwitch = await withUser(userId, async (tx) => {
      const [doc] = await tx.select().from(documents).where(eq(documents.id, docId));
      const v1Row = await tx.select().from(documentVersions).where(eq(documentVersions.id, v1Id));
      const v2Row = await tx.select().from(documentVersions).where(eq(documentVersions.id, v2Id));
      const v1Chunks = await tx.select().from(chunks).where(eq(chunks.versionId, v1Id));
      const v2Chunks = await tx.select().from(chunks).where(eq(chunks.versionId, v2Id));
      const v1Summaries = await tx
        .select()
        .from(documentSummaries)
        .where(eq(documentSummaries.versionId, v1Id));
      return {
        currentVersionId: doc?.currentVersionId,
        v1Status: v1Row[0]?.status,
        v1Bytes: v1Row[0]?.fileBytes,
        v2Status: v2Row[0]?.status,
        v1ChunkCount: v1Chunks.length,
        v1SummaryCount: v1Summaries.length,
        v2Chunks,
      };
    });

    expect(postSwitch.currentVersionId).toBe(v2Id);
    expect(postSwitch.v1Status).toBe('superseded');
    expect(postSwitch.v1Bytes).toBeNull();
    expect(postSwitch.v2Status).toBe('ready');
    expect(postSwitch.v1ChunkCount).toBe(0);
    expect(postSwitch.v1SummaryCount).toBe(0);
    expect(postSwitch.v2Chunks.some((c) => c.content.includes('| Full-time | 24 |'))).toBe(true);
    expect(
      postSwitch.v2Chunks.some(
        (c) => c.embedText.includes('Remote Work') && c.content.includes('3 days per week'),
      ),
    ).toBe(true);

    const v1FileRes = await request(app)
      .get(`/documents/${docId}/versions/${v1Id}/file`)
      .set('Cookie', cookie);
    expect(v1FileRes.status).toBe(404);
  });

  it('marks scanned.pdf as failed with SCANNED_PDF error code', async () => {
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.2.0.2')
      .send({
        firstName: 'Scanned',
        lastName: 'Tester',
        email: `scanned-${Date.now()}@example.test`,
        password: 'scanned-password-123',
      });
    expect(signup.status).toBe(201);
    const userId = signup.body.user.id as string;
    createdUserIds.push(userId);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const scannedBytes = await readFile(resolve(FIXTURES_OUT_DIR, 'scanned.pdf'));
    const up = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', scannedBytes, 'scanned.pdf');
    expect(up.status).toBe(202);
    const versionId = up.body.versionId as string;

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const verRow = await withUser(userId, async (tx) => {
      const [row] = await tx
        .select({ status: documentVersions.status, errorCode: documentVersions.errorCode })
        .from(documentVersions)
        .where(eq(documentVersions.id, versionId));
      return row;
    });
    expect(verRow?.status).toBe('failed');
    expect(verRow?.errorCode).toBe('SCANNED_PDF');
  });
});
