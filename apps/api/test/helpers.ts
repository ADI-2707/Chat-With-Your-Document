import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { closeDb, getAppPool, getDb, withUser } from '../src/db/client.js';
import { users } from '../src/db/schema.js';

let ownerPool: pg.Pool | null = null;

export function getOwnerPool(): pg.Pool {
  if (!ownerPool) {
    const url = process.env.DATABASE_URL_OWNER;
    if (!url) {
      throw new Error('DATABASE_URL_OWNER environment variable is required for tests');
    }
    ownerPool = new pg.Pool({ connectionString: url, max: 5 });
  }
  return ownerPool;
}

export async function createRawTestUser(
  emailPrefix: string,
): Promise<{ id: string; email: string }> {
  const email = `${emailPrefix}-${randomUUID()}@example.test`;
  const db = getDb();
  const [created] = await db
    .insert(users)
    .values({
      email,
      passwordHash: 'test-placeholder-hash',
    })
    .returning({ id: users.id, email: users.email });
  if (!created) {
    throw new Error('Failed to create test user');
  }
  return created;
}

export async function deleteTestUsers(userIds: string[]): Promise<void> {
  const db = getDb();
  for (const id of userIds) {
    await db.delete(users).where(eq(users.id, id));
  }
}

export async function cleanupTestConnections(): Promise<void> {
  await closeDb();
  if (ownerPool) {
    await ownerPool.end();
    ownerPool = null;
  }
}

export { getAppPool, getDb, withUser };
