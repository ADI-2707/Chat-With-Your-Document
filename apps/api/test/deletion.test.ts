import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import {
  chunks,
  citations,
  conversations,
  documentSummaries,
  documentVersions,
  documents,
  jobs,
  messages,
  sessions,
  users,
} from '../src/db/schema.js';
import { processIngestionJob } from '../src/ingest/pipeline.js';
import { persistAssistantAnswer } from '../src/chat/service.js';
import { runWorkerCycle } from '../src/worker.js';
import { FIXTURES_OUT_DIR, generateAllFixtures } from './fixtures/generate.js';
import { cleanupTestConnections, deleteTestUsers, getOwnerPool, withUser } from './helpers.js';

function extractCookie(headers: string[] | string | undefined): string {
  const list = Array.isArray(headers) ? headers : headers ? [headers] : [];
  const raw = list.find((c) => c.startsWith('lens_session='));
  if (!raw) {
    throw new Error('Missing lens_session cookie');
  }
  return raw.split(';')[0] ?? '';
}

describe('Transactional deletion and answer redaction', () => {
  let stubServer: Server;
  let stubBaseUrl = '';
  const createdUserIds: string[] = [];
  const origin = getConfig().WEB_ORIGIN;

  beforeAll(async () => {
    await generateAllFixtures();
    stubServer = createServer((_req, res) => {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'Full-time staff get 24 days [S1].' } }] })}\n\n`,
      );
      res.write('data: [DONE]\n\n');
      res.end();
    });
    await new Promise<void>((resolvePromise) =>
      stubServer.listen(0, '127.0.0.1', () => resolvePromise()),
    );
    const addr = stubServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind stub server');
    }
    stubBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
  });

  afterAll(async () => {
    await new Promise<void>((resolvePromise) => stubServer.close(() => resolvePromise()));
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  it('hard-deletes document rows, redacts derived answers, and purges account cascade', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });
    const email = `delete-${Date.now()}@example.test`;
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.4.0.1')
      .send({
        firstName: 'Delete',
        lastName: 'Tester',
        email,
        password: 'deletion-password-123',
      });
    expect(signup.status).toBe(201);
    const userId = signup.body.user.id as string;
    createdUserIds.push(userId);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v2.pdf'));
    const up = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', bytes, 'policy_v2.pdf');
    expect(up.status).toBe(202);
    const docId = up.body.documentId as string;
    const versionId = up.body.versionId as string;

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const conv = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({});
    const convId = conv.body.id as string;

    const askRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'How many annual leave days do full-time staff get?' });
    expect(askRes.status).toBe(200);

    const summaryRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'Summarize this document' });
    expect(summaryRes.status).toBe(200);

    await persistAssistantAnswer({
      userId,
      conversationId: convId,
      kind: 'not_found',
      content: "I couldn't find this in your documents.",
      scopeDocumentIds: [docId],
      closestPassages: [
        {
          documentId: docId,
          documentTitle: 'policy_v2',
          versionId,
          versionNo: 1,
          pageFrom: 1,
          pageTo: 1,
          snippet: 'Sensitive snippet to scrub on deletion.',
          score: 0.1,
        },
      ],
      citations: [],
    });

    const owner = getOwnerPool();
    const summaryBeforeDel = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM document_summaries WHERE document_id = $1',
      [docId],
    );
    expect(summaryBeforeDel.rows[0]?.cnt).toBe(1);

    const delDoc = await request(app)
      .delete(`/documents/${docId}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    expect(delDoc.status).toBe(204);

    const summaryAfterDel = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM document_summaries WHERE document_id = $1',
      [docId],
    );
    expect(summaryAfterDel.rows[0]?.cnt).toBe(0);
    const docCnt = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM documents WHERE id = $1',
      [docId],
    );
    const verCnt = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM document_versions WHERE document_id = $1',
      [docId],
    );
    const chunkCnt = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM chunks WHERE document_id = $1',
      [docId],
    );
    const jobCnt = await owner.query<{ cnt: number }>(
      'SELECT count(*)::int AS cnt FROM jobs WHERE version_id = $1',
      [versionId],
    );

    expect(docCnt.rows[0]?.cnt).toBe(0);
    expect(verCnt.rows[0]?.cnt).toBe(0);
    expect(chunkCnt.rows[0]?.cnt).toBe(0);
    expect(jobCnt.rows[0]?.cnt).toBe(0);

    const redactedState = await withUser(userId, async (tx) => {
      const msgRows = await tx.select().from(messages).where(eq(messages.conversationId, convId));
      const citRows = await tx.select().from(citations).where(eq(citations.userId, userId));
      return { msgRows, citRows };
    });

    const assistantMsg = redactedState.msgRows.find((m) => m.role === 'assistant');
    expect(assistantMsg?.kind).toBe('redacted');
    expect(assistantMsg?.content).toContain('deleted');
    expect(
      redactedState.msgRows.every(
        (m) => m.closestPassages.length === 0 && m.unverifiedSentences.length === 0,
      ),
    ).toBe(true);
    expect(redactedState.citRows[0]?.snippet).toBeNull();
    expect(redactedState.citRows[0]?.documentTitle).toBeNull();
    expect(redactedState.citRows[0]?.documentId).toBeNull();

    const fileAfterDel = await request(app)
      .get(`/documents/${docId}/versions/${versionId}/file`)
      .set('Cookie', cookie);
    expect(fileAfterDel.status).toBe(404);

    const delAcct = await request(app)
      .delete('/account')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ confirmEmail: email });
    expect(delAcct.status).toBe(204);

    const tables = [
      users.id,
      sessions.userId,
      documents.userId,
      documentVersions.userId,
      documentSummaries.userId,
      chunks.userId,
      conversations.userId,
      messages.userId,
      citations.userId,
      jobs.userId,
    ];
    expect(tables).toHaveLength(10);

    const tableNames = [
      ['users', 'id'],
      ['sessions', 'user_id'],
      ['documents', 'user_id'],
      ['document_versions', 'user_id'],
      ['document_summaries', 'user_id'],
      ['chunks', 'user_id'],
      ['conversations', 'user_id'],
      ['messages', 'user_id'],
      ['citations', 'user_id'],
      ['jobs', 'user_id'],
    ] as const;

    for (const [tbl, col] of tableNames) {
      const res = await owner.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt FROM ${tbl} WHERE ${col} = $1`,
        [userId],
      );
      expect(res.rows[0]?.cnt).toBe(0);
    }
  });
});
