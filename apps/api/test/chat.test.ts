import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { documentSummaries } from '../src/db/schema.js';
import { processIngestionJob } from '../src/ingest/pipeline.js';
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

function parseSseEvents(raw: string): Array<{ event: string; data: unknown }> {
  const blocks = raw.split('\n\n').filter((b) => b.trim() && !b.startsWith(':'));
  return blocks.map((block) => {
    let event = 'message';
    let dataStr = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataStr += line.slice(5).trim();
      }
    }
    return {
      event,
      data: dataStr ? (JSON.parse(dataStr) as unknown) : null,
    };
  });
}

describe('SSE chat endpoints and stub LLM orchestration', () => {
  let stubServer: Server;
  let stubBaseUrl = '';
  let stubMode: 'answer' | 'rate_limit' | 'unverified_number' | 'uncited' = 'answer';
  let llmCallCount = 0;

  const createdUserIds: string[] = [];
  const origin = getConfig().WEB_ORIGIN;

  beforeAll(async () => {
    await generateAllFixtures();
    stubServer = createServer((_req, res) => {
      llmCallCount += 1;
      if (stubMode === 'rate_limit') {
        res.statusCode = 429;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { message: 'rate limited' } }));
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      if (stubMode === 'unverified_number') {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'Full-time staff get 99 days of annual leave [S1].' } }] })}\n\n`,
        );
      } else if (stubMode === 'uncited') {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'Full-time staff get 24 days.' } }] })}\n\n`,
        );
      } else {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'Full-time staff get 24 days ' } }] })}\n\n`,
        );
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'of annual leave [S1].' } }] })}\n\n`,
        );
      }
      res.write('data: [DONE]\n\n');
      res.end();
    });

    await new Promise<void>((resolvePromise) => {
      stubServer.listen(0, '127.0.0.1', () => resolvePromise());
    });
    const addr = stubServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind stub LLM server');
    }
    stubBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
  });

  afterAll(async () => {
    await new Promise<void>((resolvePromise) => stubServer.close(() => resolvePromise()));
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  it('streams cited answers, refuses unanswerable questions before LLM, and falls back on 429', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });

    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.3.0.1')
      .send({
        firstName: 'Chat',
        lastName: 'Tester',
        email: `chat-${Date.now()}@example.test`,
        password: 'chat-test-password-123',
      });
    expect(signup.status).toBe(201);
    createdUserIds.push(signup.body.user.id as string);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const v2Bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v2.pdf'));
    const upload = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', v2Bytes, 'policy_v2.pdf');
    expect(upload.status).toBe(202);
    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const conv = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({});
    expect(conv.status).toBe(201);
    const convId = conv.body.id as string;

    llmCallCount = 0;
    stubMode = 'answer';
    const askRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({
        content: 'How many annual leave days do full-time employees get?',
        documentIds: [upload.body.documentId as string],
      });

    expect(askRes.status).toBe(200);
    const events = parseSseEvents(askRes.text);
    const finalEvt = events.find((e) => e.event === 'final')?.data as {
      kind: string;
      content: string;
      citations: Array<{ marker: number; versionNo: number }>;
    };
    expect(finalEvt.kind).toBe('answer');
    expect(finalEvt.content).toContain('[S1]');
    expect(finalEvt.citations[0]?.versionNo).toBe(1);
    expect(llmCallCount).toBe(1);

    const callsBeforeUnanswerable = llmCallCount;
    const refuseRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'What is the stock ticker symbol on NASDAQ?' });
    expect(refuseRes.status).toBe(200);
    const refuseEvents = parseSseEvents(refuseRes.text);
    const refuseFinal = refuseEvents.find((e) => e.event === 'final')?.data as { kind: string };
    expect(refuseFinal.kind).toBe('not_found');
    expect(llmCallCount).toBe(callsBeforeUnanswerable);

    stubMode = 'rate_limit';
    const fallbackRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'How many annual leave days do part-time employees get?' });
    expect(fallbackRes.status).toBe(200);
    const fallbackEvents = parseSseEvents(fallbackRes.text);
    const fallbackFinal = fallbackEvents.find((e) => e.event === 'final')?.data as {
      kind: string;
      citations: unknown[];
    };
    expect(fallbackFinal.kind).toBe('fallback_passages');
    expect(fallbackFinal.citations.length).toBeGreaterThan(0);

    const detail = await request(app).get(`/conversations/${convId}`).set('Cookie', cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.conversation.title).toContain('How many annual leave days');
    expect(detail.body.messages).toHaveLength(6);

    stubMode = 'unverified_number';
    const unverifiedRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'How many annual leave days do full-time employees get?' });
    expect(unverifiedRes.status).toBe(200);

    stubMode = 'uncited';
    const uncitedRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'How many annual leave days do full-time employees get?' });
    expect(uncitedRes.status).toBe(200);

    const reloaded = await request(app).get(`/conversations/${convId}`).set('Cookie', cookie);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body.messages).toHaveLength(10);
    const persistedUnverified = reloaded.body.messages[7] as {
      unverifiedSentences: Array<{ unverifiedNumbers: string[] }>;
    };
    expect(persistedUnverified.unverifiedSentences).toHaveLength(1);
    expect(persistedUnverified.unverifiedSentences[0]?.unverifiedNumbers).toEqual(['99']);
    const persistedUncited = reloaded.body.messages[9] as {
      kind: string;
      closestPassages: Array<{ documentId: string }>;
    };
    expect(persistedUncited.kind).toBe('not_found');
    expect(persistedUncited.closestPassages.length).toBeGreaterThan(0);

    llmCallCount = 0;
    stubMode = 'answer';
    const firstSummaryRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({
        content: 'Summarize this document',
        documentIds: [upload.body.documentId as string],
      });
    expect(firstSummaryRes.status).toBe(200);
    const firstSummaryEvents = parseSseEvents(firstSummaryRes.text);
    const firstSummaryFinal = firstSummaryEvents.find((e) => e.event === 'final')?.data as {
      kind: string;
      content: string;
      citations: Array<{ marker: number; versionNo: number }>;
    };
    expect(firstSummaryFinal.kind).toBe('answer');
    expect(firstSummaryFinal.citations.length).toBeGreaterThan(0);
    expect(llmCallCount).toBe(1);

    const cachedSummaryRes = await request(app)
      .post(`/conversations/${convId}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({
        content: 'describe this doc',
        documentIds: [upload.body.documentId as string],
      });
    expect(cachedSummaryRes.status).toBe(200);
    const cachedSummaryEvents = parseSseEvents(cachedSummaryRes.text);
    const cachedSummaryFinal = cachedSummaryEvents.find((e) => e.event === 'final')?.data as {
      kind: string;
      content: string;
      citations: Array<{ marker: number; versionNo: number }>;
    };
    expect(cachedSummaryFinal.kind).toBe('answer');
    expect(cachedSummaryFinal.content).toBe(firstSummaryFinal.content);
    expect(cachedSummaryFinal.citations.length).toBeGreaterThan(0);
    expect(llmCallCount).toBe(1);
  });

  it('refuses summary requests cleanly with no_documents when user has zero ready docs', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.3.0.2')
      .send({
        firstName: 'Empty',
        lastName: 'Tester',
        email: `empty-summary-${Date.now()}@example.test`,
        password: 'chat-test-password-123',
      });
    expect(signup.status).toBe(201);
    createdUserIds.push(signup.body.user.id as string);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const conv = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({});
    expect(conv.status).toBe(201);

    const callsBefore = llmCallCount;
    const res = await request(app)
      .post(`/conversations/${conv.body.id as string}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'Summarize this document' });
    expect(res.status).toBe(200);
    const finalEvt = parseSseEvents(res.text).find((e) => e.event === 'final')?.data as {
      kind: string;
      reason?: string;
    };
    expect(finalEvt.kind).toBe('not_found');
    expect(finalEvt.reason).toBe('no_documents');
    expect(llmCallCount).toBe(callsBefore);
  });

  it('handles multi-document summary across ready docs without writing single-doc cache', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.3.0.3')
      .send({
        firstName: 'Multi',
        lastName: 'Tester',
        email: `multi-summary-${Date.now()}@example.test`,
        password: 'chat-test-password-123',
      });
    expect(signup.status).toBe(201);
    const userId = signup.body.user.id as string;
    createdUserIds.push(userId);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const pdfBytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v2.pdf'));
    const mdBytes = await readFile(resolve(FIXTURES_OUT_DIR, 'notes.md'));

    const up1 = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', pdfBytes, 'policy_v2.pdf');
    expect(up1.status).toBe(202);
    const doc1Id = up1.body.documentId as string;

    const up2 = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', mdBytes, 'notes.md');
    expect(up2.status).toBe(202);
    const doc2Id = up2.body.documentId as string;

    expect(await runWorkerCycle(processIngestionJob)).toBe(true);
    expect(await runWorkerCycle(processIngestionJob)).toBe(true);

    const conv = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({});
    expect(conv.status).toBe(201);

    stubMode = 'answer';
    const res = await request(app)
      .post(`/conversations/${conv.body.id as string}/messages`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ content: 'Summarize my documents' });
    expect(res.status).toBe(200);

    const events = parseSseEvents(res.text);
    const sourcesEvt = events.find((e) => e.event === 'sources')?.data as Array<{
      documentId: string;
    }>;
    const sourceDocIds = new Set(sourcesEvt.map((s) => s.documentId));
    expect(sourceDocIds.has(doc1Id)).toBe(true);
    expect(sourceDocIds.has(doc2Id)).toBe(true);

    const finalEvt = events.find((e) => e.event === 'final')?.data as {
      kind: string;
      citations: unknown[];
    };
    expect(finalEvt.kind).toBe('answer');
    expect(finalEvt.citations.length).toBeGreaterThan(0);

    const cachedRows = await withUser(userId, async (tx) => tx.select().from(documentSummaries));
    expect(cachedRows).toHaveLength(0);
  });

  it('paginates conversations via cursor and rejects invalid cursors', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.3.0.4')
      .send({
        firstName: 'Page',
        lastName: 'Tester',
        email: `paginate-${Date.now()}@example.test`,
        password: 'chat-test-password-123',
      });
    expect(signup.status).toBe(201);
    createdUserIds.push(signup.body.user.id as string);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const createdIds: string[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/conversations')
        .set('Origin', origin)
        .set('Cookie', cookie)
        .send({});
      expect(res.status).toBe(201);
      createdIds.push(res.body.id as string);
    }

    const page1 = await request(app).get('/conversations?limit=2').set('Cookie', cookie);
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app)
      .get(`/conversations?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`)
      .set('Cookie', cookie);
    expect(page2.status).toBe(200);
    expect(page2.body.items).toHaveLength(2);
    expect(typeof page2.body.nextCursor).toBe('string');

    const page3 = await request(app)
      .get(`/conversations?limit=2&cursor=${encodeURIComponent(page2.body.nextCursor as string)}`)
      .set('Cookie', cookie);
    expect(page3.status).toBe(200);
    expect(page3.body.items).toHaveLength(1);
    expect(page3.body.nextCursor).toBeNull();

    const collectedIds = [
      ...(page1.body.items as Array<{ id: string }>).map((c) => c.id),
      ...(page2.body.items as Array<{ id: string }>).map((c) => c.id),
      ...(page3.body.items as Array<{ id: string }>).map((c) => c.id),
    ];
    expect(new Set(collectedIds).size).toBe(5);
    for (const id of createdIds) {
      expect(collectedIds).toContain(id);
    }

    const badCursor = await request(app)
      .get('/conversations?limit=2&cursor=not-a-valid-cursor')
      .set('Cookie', cookie);
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.error.code).toBe('VALIDATION');
  });

  it('paginates conversation messages newest-first via limit and before cursor', async () => {
    const app = createApp({ llmBaseUrlOverride: stubBaseUrl, llmApiKeyOverride: 'stub-key' });
    const signup = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.3.0.5')
      .send({
        firstName: 'Msg',
        lastName: 'Tester',
        email: `msg-page-${Date.now()}@example.test`,
        password: 'chat-test-password-123',
      });
    expect(signup.status).toBe(201);
    createdUserIds.push(signup.body.user.id as string);
    const cookie = extractCookie(signup.headers['set-cookie']);

    const conv = await request(app)
      .post('/conversations')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({});
    expect(conv.status).toBe(201);
    const convId = conv.body.id as string;

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post(`/conversations/${convId}/messages`)
        .set('Origin', origin)
        .set('Cookie', cookie)
        .send({ content: `Question ${i}` });
      expect(res.status).toBe(200);
    }

    const latestDetail = await request(app)
      .get(`/conversations/${convId}?limit=2`)
      .set('Cookie', cookie);
    expect(latestDetail.status).toBe(200);
    expect(latestDetail.body.messages).toHaveLength(2);
    expect(typeof latestDetail.body.nextCursor).toBe('string');

    const older1 = await request(app)
      .get(
        `/conversations/${convId}/messages?limit=2&before=${encodeURIComponent(latestDetail.body.nextCursor as string)}`,
      )
      .set('Cookie', cookie);
    expect(older1.status).toBe(200);
    expect(older1.body.items).toHaveLength(2);
    expect(typeof older1.body.nextCursor).toBe('string');

    const older2 = await request(app)
      .get(
        `/conversations/${convId}/messages?limit=2&before=${encodeURIComponent(older1.body.nextCursor as string)}`,
      )
      .set('Cookie', cookie);
    expect(older2.status).toBe(200);
    expect(older2.body.items).toHaveLength(2);
    expect(older2.body.nextCursor).toBeNull();

    const fullDetail = await request(app).get(`/conversations/${convId}`).set('Cookie', cookie);
    expect(fullDetail.status).toBe(200);
    const expectedIds = (fullDetail.body.messages as Array<{ id: string }>).map((m) => m.id);
    const pagedIds = [
      ...(older2.body.items as Array<{ id: string }>).map((m) => m.id),
      ...(older1.body.items as Array<{ id: string }>).map((m) => m.id),
      ...(latestDetail.body.messages as Array<{ id: string }>).map((m) => m.id),
    ];
    expect(pagedIds).toEqual(expectedIds);
  });
});
