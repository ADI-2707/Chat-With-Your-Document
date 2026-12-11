import { eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export type DbSchema = typeof schema;
export type DbClient = NodePgDatabase<DbSchema>;
export type Tx = Parameters<Parameters<DbClient['transaction']>[0]>[0];

let cachedPool: pg.Pool | null = null;
let cachedDb: DbClient | null = null;

export function getAppPool(): pg.Pool {
  if (!cachedPool) {
    const connectionString = process.env.DATABASE_URL_APP;
    if (!connectionString) {
      throw new Error('DATABASE_URL_APP environment variable is required');
    }
    cachedPool = new pg.Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
    });
  }
  return cachedPool;
}

export function getDb(): DbClient {
  if (!cachedDb) {
    cachedDb = drizzle(getAppPool(), { schema });
  }
  return cachedDb;
}

export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}

export async function closeDb(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}

export async function createEphemeralUser(email: string): Promise<{ id: string }> {
  const db = getDb();
  const [created] = await db
    .insert(schema.users)
    .values({ email, passwordHash: 'eval-placeholder' })
    .returning({ id: schema.users.id });
  if (!created) {
    throw new Error('Failed to create ephemeral user');
  }
  return created;
}

export async function deleteEphemeralUser(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}
