import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { chunks, documentSummaries } from '../src/db/schema.js';
import { processIngestionJob } from '../src/ingest/pipeline.js';
import { retrieveCandidates } from '../src/rag/retrieve.js';
import { getCachedVersionSummary, saveCachedVersionSummary } from '../src/rag/summarize.js';
import { runWorkerCycle } from '../src/worker.js';
import { FIXTURES_OUT_DIR, generateAllFixtures } from './fixtures/generate.js';
import { cleanupTestConnections, deleteTestUsers, getAppPool, withUser } from './helpers.js';

function extractCookie(headers: string[] | string | undefined): string {
  const list = Array.isArray(headers) ? headers : headers ? [headers] : [];
  const raw = list.find((c) => c.startsWith('lens_session='));
  if (!raw) {
    throw new Error('Missing lens_session cookie');
  }
  return raw.split(';')[0] ?? '';
}

describe('Cross-tenant isolation across API and Postgres RLS', () => {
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

  it('prevents user B from reading, retrieving, chatting with, or modifying user A data', async () => {
    const signupA = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.5.0.1')
      .send({
        firstName: 'Iso',
        lastName: 'Alpha',
        email: `iso-a-${Date.now()}@example.test`,
        password: 'isolation-password-123',
      });
    expect(signupA.status).toBe(201);
    const userA = signupA.body.user.id as string;
    createdUserIds.push(userA);
    const cookieA = extractCookie(signupA.headers['set-cookie']);

    const signupB = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.5.0.2')
      .send({
        firstName: 'Iso',
        lastName: 'Beta',
        email: `iso-b-${Date.now()}@example.test`,
        password: 'isolation-password-123',
      });
    expect(signupB.status).toBe(201);
    const userB = signupB.body.user.id as string;
    createdUserIds.push(userB);
    const cookieB = extractCookie(signupB.headers['set-cookie']);

    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v1.pdf'));
    const upA = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookieA)
      .field('mode', 'auto')
      .attach('file', bytes, 'policy_v1.pdf');
    expect(upA.status).toBe(202);
    const docIdA = upA.body.documentId as string;
    const verIdA = upA.body.versionId as string;

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const convA = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookieA)
      .send({});
    const convIdA = convA.body.id as string;

    const listB = await request(app).get('/documents').set('Cookie', cookieB);
    expect(listB.status).toBe(200);
    expect(listB.body).toEqual([]);

    const pageDocsB = await request(app).get('/documents/page?limit=10').set('Cookie', cookieB);
    expect(pageDocsB.status).toBe(200);
    expect(pageDocsB.body).toEqual({ items: [], nextCursor: null });

    expect(
      (await request(app).get(`/conversations/${convIdA}/messages?limit=10`).set('Cookie', cookieB))
        .status,
    ).toBe(404);

    expect((await request(app).get(`/documents/${docIdA}`).set('Cookie', cookieB)).status).toBe(
      404,
    );
    expect(
      (
        await request(app)
          .get(`/documents/${docIdA}/versions/${verIdA}/file`)
          .set('Cookie', cookieB)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/documents/${docIdA}`)
          .set('Origin', origin)
          .set('Cookie', cookieB)
          .send({ title: 'Hijacked' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/documents/${docIdA}`)
          .set('Origin', origin)
          .set('Cookie', cookieB)
      ).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/conversations/${convIdA}`).set('Cookie', cookieB)).status,
    ).toBe(404);
    const convListB = await request(app).get('/conversations?limit=10').set('Cookie', cookieB);
    expect(convListB.status).toBe(200);
    expect(convListB.body).toEqual({ items: [], nextCursor: null });
    expect(
      (
        await request(app)
          .post(`/conversations/${convIdA}/messages`)
          .set('Origin', origin)
          .set('Cookie', cookieB)
          .send({ content: 'Full-time leave?' })
      ).status,
    ).toBe(404);

    const retrievedForB = await retrieveCandidates({
      userId: userB,
      query: 'How many annual leave days do full-time employees get?',
    });
    expect(retrievedForB.hasReadyDocuments).toBe(false);
    expect(retrievedForB.candidates).toEqual([]);

    const convB = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookieB)
      .send({});
    const convIdB = convB.body.id as string;

    const askB = await request(app)
      .post(`/conversations/${convIdB}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookieB)
      .send({ content: 'How many annual leave days do full-time employees get?' });
    expect(askB.status).toBe(200);
    expect(askB.text).toContain('"kind":"not_found"');
    expect(askB.text).not.toContain('ACME Employee Handbook');

    const rawNoCtx = await getAppPool().query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM chunks',
    );
    expect(rawNoCtx.rows[0]?.cnt).toBe(0);

    await saveCachedVersionSummary({
      userId: userA,
      documentId: docIdA,
      versionId: verIdA,
      coverageMode: 'full',
      chunkCount: 1,
      content: 'Tenant A confidential summary [S1].',
      citations: [],
    });

    const summaryForB = await getCachedVersionSummary(userB, verIdA);
    expect(summaryForB).toBeNull();

    const askSummaryB = await request(app)
      .post(`/conversations/${convIdB}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookieB)
      .send({ content: 'Summarize this document', documentIds: [docIdA] });
    expect(askSummaryB.status).toBe(200);
    expect(askSummaryB.text).toContain('"reason":"no_documents"');
    expect(askSummaryB.text).not.toContain('Tenant A confidential summary');

    const rawSummariesNoCtx = await getAppPool().query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM document_summaries',
    );
    expect(rawSummariesNoCtx.rows[0]?.cnt).toBe(0);

    const summariesForB = await withUser(userB, async (tx) => tx.select().from(documentSummaries));
    expect(summariesForB).toHaveLength(0);

    const chunksForB = await withUser(userB, async (tx) => tx.select().from(chunks));
    expect(chunksForB).toHaveLength(0);
  });
});
