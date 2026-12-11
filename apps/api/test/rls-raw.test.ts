import { afterAll, describe, expect, it } from 'vitest';
import { chunks, documentVersions, documents } from '../src/db/schema.js';
import {
  cleanupTestConnections,
  createRawTestUser,
  deleteTestUsers,
  getAppPool,
  withUser,
} from './helpers.js';

describe('Row-Level Security raw database isolation', () => {
  const createdUsers: string[] = [];

  afterAll(async () => {
    await deleteTestUsers(createdUsers);
    await cleanupTestConnections();
  });

  it('returns zero rows without app.user_id and blocks cross-tenant access', async () => {
    const userA = await createRawTestUser('rls-a');
    const userB = await createRawTestUser('rls-b');
    createdUsers.push(userA.id, userB.id);

    const zeroVector = new Array<number>(384).fill(0.01);

    await withUser(userA.id, async (tx) => {
      const [doc] = await tx
        .insert(documents)
        .values({
          userId: userA.id,
          title: 'Private Policy',
          titleKey: 'private-policy',
        })
        .returning({ id: documents.id });

      if (!doc) {
        throw new Error('Document insert failed');
      }

      const [ver] = await tx
        .insert(documentVersions)
        .values({
          userId: userA.id,
          documentId: doc.id,
          versionNo: 1,
          originalName: 'policy.pdf',
          mimeType: 'application/pdf',
          byteSize: 128,
          sha256: Buffer.from('abc123'),
          status: 'ready',
        })
        .returning({ id: documentVersions.id });

      if (!ver) {
        throw new Error('Version insert failed');
      }

      await tx.insert(chunks).values({
        userId: userA.id,
        documentId: doc.id,
        versionId: ver.id,
        ord: 0,
        kind: 'text',
        headingPath: 'General',
        pageFrom: 1,
        pageTo: 1,
        content: 'Confidential tenant A clause.',
        embedText:
          'Document: Private Policy | Section: General | Page 1\nConfidential tenant A clause.',
        tokenCount: 12,
        embedding: zeroVector,
      });
    });

    const pool = getAppPool();
    const rawChunks = await pool.query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM chunks');
    const rawDocs = await pool.query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM documents');
    expect(rawChunks.rows[0]?.cnt).toBe(0);
    expect(rawDocs.rows[0]?.cnt).toBe(0);

    const seenByB = await withUser(userB.id, async (tx) => {
      const bDocs = await tx.select().from(documents);
      const bChunks = await tx.select().from(chunks);
      return { docs: bDocs.length, chunks: bChunks.length };
    });
    expect(seenByB).toEqual({ docs: 0, chunks: 0 });

    const seenByA = await withUser(userA.id, async (tx) => {
      const aDocs = await tx.select().from(documents);
      const aChunks = await tx.select().from(chunks);
      return { docs: aDocs.length, chunks: aChunks.length };
    });
    expect(seenByA).toEqual({ docs: 1, chunks: 1 });

    await expect(
      withUser(userB.id, async (tx) => {
        await tx.insert(documents).values({
          userId: userA.id,
          title: 'Spoofed',
          titleKey: 'spoofed',
        });
      }),
    ).rejects.toThrow();
  });
});
