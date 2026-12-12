import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { authRateLimits } from '../src/db/schema.js';
import { buildChangePasswordLockTargets } from '../src/http/authLock.js';
import { cleanupTestConnections, deleteTestUsers, getDb } from './helpers.js';

function extractSessionCookie(setCookieHeader: string[] | string | undefined): string {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies.find((c) => c.startsWith('lens_session='));
  if (!match) {
    throw new Error('Missing lens_session cookie');
  }
  return match;
}

describe('Account password change integration', () => {
  const app = createApp();
  const origin = getConfig().WEB_ORIGIN;
  const createdUserIds: string[] = [];
  const touchedLockKeys = new Set<string>();

  afterAll(async () => {
    const db = getDb();
    if (touchedLockKeys.size > 0) {
      await db.delete(authRateLimits).where(inArray(authRateLimits.key, [...touchedLockKeys]));
    }
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  it('rejects unauthenticated requests', async () => {
    const res = await request(app)
      .post('/account/password')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.1.1')
      .send({
        currentPassword: 'old-strong-password',
        newPassword: 'new-strong-password',
      });

    expect(res.status).toBe(401);
  });

  it('rejects incorrect current password and allows changing password with session rotation', async () => {
    const email = `pw-${randomUUID()}@example.test`;
    const initialPassword = 'initial-strong-password';
    const nextPassword = 'updated-strong-password';
    const ip = '10.0.1.2';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({
        firstName: 'Ada',
        lastName: 'Lovelace',
        email,
        password: initialPassword,
      });

    expect(signupRes.status).toBe(201);
    const userId = signupRes.body.user.id as string;
    createdUserIds.push(userId);
    for (const target of buildChangePasswordLockTargets(userId, ip)) {
      touchedLockKeys.add(target.key);
    }

    const oldCookie = extractSessionCookie(signupRes.headers['set-cookie']);

    const badRes = await request(app)
      .post('/account/password')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .set('Cookie', oldCookie)
      .send({
        currentPassword: 'wrong-password-here',
        newPassword: nextPassword,
      });

    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe('INVALID_PASSWORD');

    const okRes = await request(app)
      .post('/account/password')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .set('Cookie', oldCookie)
      .send({
        currentPassword: initialPassword,
        newPassword: nextPassword,
      });

    expect(okRes.status).toBe(204);
    const rotatedCookie = extractSessionCookie(okRes.headers['set-cookie']);

    const oldSessionCheck = await request(app).get('/auth/me').set('Cookie', oldCookie);
    expect(oldSessionCheck.status).toBe(401);

    const newSessionCheck = await request(app).get('/auth/me').set('Cookie', rotatedCookie);
    expect(newSessionCheck.status).toBe(200);

    const oldLoginRes = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password: initialPassword });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password: nextPassword });
    expect(newLoginRes.status).toBe(200);
  });

  it('rejects reusing the same password', async () => {
    const email = `pw-same-${randomUUID()}@example.test`;
    const password = 'same-strong-password';
    const ip = '10.0.1.3';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({
        firstName: 'Grace',
        lastName: 'Hopper',
        email,
        password,
      });

    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);
    const cookie = extractSessionCookie(signupRes.headers['set-cookie']);

    const res = await request(app)
      .post('/account/password')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .set('Cookie', cookie)
      .send({
        currentPassword: password,
        newPassword: password,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('locks password changes after exceeding free failed attempts', async () => {
    const email = `pw-lock-${randomUUID()}@example.test`;
    const password = 'valid-strong-password';
    const ip = '10.0.1.4';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({
        firstName: 'Alan',
        lastName: 'Turing',
        email,
        password,
      });

    expect(signupRes.status).toBe(201);
    const userId = signupRes.body.user.id as string;
    createdUserIds.push(userId);
    for (const target of buildChangePasswordLockTargets(userId, ip)) {
      touchedLockKeys.add(target.key);
    }

    const cookie = extractSessionCookie(signupRes.headers['set-cookie']);

    for (let i = 0; i < 3; i += 1) {
      const failRes = await request(app)
        .post('/account/password')
        .set('Origin', origin)
        .set('X-Forwarded-For', ip)
        .set('Cookie', cookie)
        .send({
          currentPassword: 'wrong-password-val',
          newPassword: 'another-strong-password',
        });
      expect(failRes.status).toBe(400);
      expect(failRes.body.error.code).toBe('INVALID_PASSWORD');
    }

    const lockedRes = await request(app)
      .post('/account/password')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .set('Cookie', cookie)
      .send({
        currentPassword: 'wrong-password-val',
        newPassword: 'another-strong-password',
      });

    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.error.code).toBe('RATE_LIMITED');
    expect(lockedRes.body.error.retryAfterSeconds).toBeGreaterThan(0);
  });
});
