import { randomBytes, randomUUID } from 'node:crypto';
import { MAX_FILE_BYTES } from '@lens/shared';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { claimNextJob, completeJob } from '../src/ingest/jobs.js';
import { cleanupTestConnections, deleteTestUsers } from './helpers.js';

function extractCookie(headers: string[] | string | undefined): string {
  const list = Array.isArray(headers) ? headers : headers ? [headers] : [];
  const raw = list.find((c) => c.startsWith('lens_session='));
  if (!raw) {
    throw new Error('Missing lens_session cookie');
  }
  return raw.split(';')[0] ?? '';
}

describe('Document upload, validation, and job claiming', () => {
  const app = createApp();
  const origin = getConfig().WEB_ORIGIN;
  const createdUserIds: string[] = [];

  afterAll(async () => {
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  async function signupUser(ipSuffix: string): Promise<string> {
    const email = `upload-${randomUUID()}@example.test`;
    const res = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', `10.1.0.${ipSuffix}`)
      .send({
        firstName: 'Upload',
        lastName: 'Tester',
        email,
        password: 'upload-test-password-123',
      });
    expect(res.status).toBe(201);
    createdUserIds.push(res.body.user.id as string);
    return extractCookie(res.headers['set-cookie']);
  }

  it('rejects oversized uploads and spoofed file extensions', async () => {
    const cookie = await signupUser('1');

    const tooBig = Buffer.alloc(MAX_FILE_BYTES + 1024, 0x41);
    const bigRes = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .attach('file', tooBig, 'huge.txt');
    expect(bigRes.status).toBe(413);
    expect(bigRes.body.error.code).toBe('FILE_TOO_LARGE');

    const binaryBytes = Buffer.from([0x4d, 0x5a, 0x90, 0x00, ...randomBytes(64)]);
    const badRes = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .attach('file', binaryBytes, 'payload.pdf');
    expect(badRes.status).toBe(415);
    expect(badRes.body.error.code).toBe('UNSUPPORTED_TYPE');
  });

  it('handles deduplication, version decision, file headers, and SKIP LOCKED job claiming', async () => {
    const cookie = await signupUser('2');
    const content1 = Buffer.from('# Leave Policy\n\nFull-time employees get 20 days.\n', 'utf8');

    const res1 = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', content1, 'Leave_Policy_v1.md');

    expect(res1.status).toBe(202);
    expect(res1.body.status).toBe('queued');
    const docId = res1.body.documentId as string;
    const ver1Id = res1.body.versionId as string;

    const claimed = await claimNextJob();
    expect(claimed).not.toBeNull();
    expect(claimed?.versionId).toBe(ver1Id);
    expect(claimed?.attempts).toBe(1);
    if (claimed) {
      await completeJob(claimed.id);
    }

    const fileRes = await request(app)
      .get(`/documents/${docId}/versions/${ver1Id}/file`)
      .set('Cookie', cookie);
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers['x-content-type-options']).toBe('nosniff');
    expect(fileRes.headers['content-security-policy']).toBe('sandbox');
    expect(fileRes.headers['content-disposition']).toContain('inline;');

    const dupRes = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', content1, 'Leave_Policy_copy.md');
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_FILE');

    const content2 = Buffer.from('# Leave Policy\n\nFull-time employees get 24 days.\n', 'utf8');
    const decisionRes = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'auto')
      .attach('file', content2, 'Leave_Policy_v2.md');
    expect(decisionRes.status).toBe(200);
    expect(decisionRes.body.needsDecision).toBe(true);
    expect(decisionRes.body.candidate.documentId).toBe(docId);

    const ver2Res = await request(app)
      .post('/documents')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .field('mode', 'new_version')
      .field('documentId', docId)
      .attach('file', content2, 'Leave_Policy_v2.md');
    expect(ver2Res.status).toBe(202);

    const claimed2 = await claimNextJob();
    expect(claimed2?.versionId).toBe(ver2Res.body.versionId);
    if (claimed2) {
      await completeJob(claimed2.id);
    }
  });

  it('paginates documents via GET /documents/page and rejects invalid cursors', async () => {
    const cookie = await signupUser('2');

    const createdDocIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const content = Buffer.from(`# Document ${i}\n\nUnique content ${i}.\n`, 'utf8');
      const res = await request(app)
        .post('/documents')
        .set('Origin', origin)
        .set('Cookie', cookie)
        .field('mode', 'new_document')
        .attach('file', content, `Doc_${i}.md`);
      expect(res.status).toBe(202);
      createdDocIds.push(res.body.documentId as string);
    }

    const page1 = await request(app).get('/documents/page?limit=2').set('Cookie', cookie);
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app)
      .get(`/documents/page?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`)
      .set('Cookie', cookie);
    expect(page2.status).toBe(200);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.nextCursor).toBeNull();

    const collected = [
      ...(page1.body.items as Array<{ id: string }>).map((d) => d.id),
      ...(page2.body.items as Array<{ id: string }>).map((d) => d.id),
    ];
    expect(new Set(collected).size).toBe(3);
    for (const id of createdDocIds) {
      expect(collected).toContain(id);
    }

    const badCursor = await request(app)
      .get('/documents/page?limit=2&cursor=invalid')
      .set('Cookie', cookie);
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.error.code).toBe('VALIDATION');
  });
});
