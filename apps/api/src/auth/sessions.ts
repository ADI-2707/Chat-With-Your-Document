import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { Response } from 'express';
import { getConfig } from '../config.js';
import { getDb } from '../db/client.js';
import { sessions, users } from '../db/schema.js';

export const SESSION_COOKIE_NAME = 'lens_session';
const ONE_HOUR_MS = 60 * 60 * 1000;

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): Buffer {
  return createHash('sha256').update(rawToken, 'utf8').digest();
}

export function hashClientIp(ip: string | undefined): Buffer | null {
  if (!ip) {
    return null;
  }
  return createHash('sha256').update(`${ip}:${getConfig().IP_PEPPER}`, 'utf8').digest();
}

function getTtlMs(): number {
  return getConfig().SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
}

export async function createSession(params: {
  userId: string;
  userAgent?: string;
  ip?: string;
}): Promise<string> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + getTtlMs());
  const db = getDb();

  await db.insert(sessions).values({
    userId: params.userId,
    tokenHash,
    expiresAt,
    userAgent: params.userAgent ? params.userAgent.slice(0, 512) : null,
    ipHash: hashClientIp(params.ip),
  });

  return rawToken;
}

export interface AuthenticatedSession {
  sessionId: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
}

export async function findActiveSession(rawToken: string): Promise<AuthenticatedSession | null> {
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const db = getDb();

  const rows = await db
    .select({
      sessionId: sessions.id,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  if (now.getTime() - row.lastSeenAt.getTime() >= ONE_HOUR_MS) {
    await db
      .update(sessions)
      .set({
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + getTtlMs()),
      })
      .where(eq(sessions.id, row.sessionId));
  }

  return {
    sessionId: row.sessionId,
    user: {
      id: row.userId,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
    },
  };
}

export async function revokeSession(rawToken: string): Promise<void> {
  if (!rawToken) {
    return;
  }
  const db = getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(rawToken)));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(): Promise<number> {
  const db = getDb();
  const deleted = await db
    .delete(sessions)
    .where(lt(sessions.expiresAt, new Date()))
    .returning({ id: sessions.id });
  return deleted.length;
}

export function setSessionCookie(res: Response, rawToken: string): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getConfig().COOKIE_SECURE,
    path: '/',
    maxAge: getTtlMs(),
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getConfig().COOKIE_SECURE,
    path: '/',
  });
}
