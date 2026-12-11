import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createSession,
  findActiveSession,
  generateSessionToken,
  hashSessionToken,
  purgeExpiredSessions,
  revokeAllUserSessions,
  revokeSession,
} from '../src/auth/sessions.js';
import { sessions } from '../src/db/schema.js';
import { cleanupTestConnections, createRawTestUser, deleteTestUsers, getDb } from './helpers.js';

describe('Opaque session tokens', () => {
  const createdUsers: string[] = [];

  afterAll(async () => {
    await deleteTestUsers(createdUsers);
    await cleanupTestConnections();
  });

  it('stores sha256 token hash, resolves active sessions, and revokes properly', async () => {
    const user = await createRawTestUser('session-test');
    createdUsers.push(user.id);

    const token1 = await createSession({ userId: user.id, userAgent: 'vitest', ip: '127.0.0.1' });
    const token2 = await createSession({ userId: user.id, userAgent: 'vitest', ip: '127.0.0.1' });

    const db = getDb();
    const stored = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(stored).toHaveLength(2);
    expect(stored.some((s) => s.tokenHash.equals(hashSessionToken(token1)))).toBe(true);

    const active1 = await findActiveSession(token1);
    expect(active1?.user.id).toBe(user.id);

    await revokeSession(token1);
    expect(await findActiveSession(token1)).toBeNull();
    expect(await findActiveSession(token2)).not.toBeNull();

    await revokeAllUserSessions(user.id);
    expect(await findActiveSession(token2)).toBeNull();
  });

  it('rejects and purges expired sessions', async () => {
    const user = await createRawTestUser('session-exp');
    createdUsers.push(user.id);

    const rawToken = generateSessionToken();
    const db = getDb();
    await db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: new Date(Date.now() - 60000),
    });

    expect(await findActiveSession(rawToken)).toBeNull();
    const purged = await purgeExpiredSessions();
    expect(purged).toBeGreaterThanOrEqual(1);
  });
});
