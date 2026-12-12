import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { authRateLimits, sessions, users } from '../src/db/schema.js';
import { buildLoginLockTargets } from '../src/http/authLock.js';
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

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

describe('Auth endpoints integration', () => {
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

  it('rejects POST requests without matching Origin header', async () => {
    const res = await request(app).post('/auth/login').send({
      email: 'nobody@example.test',
      password: 'some-long-password',
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BAD_ORIGIN');
  });

  it('rejects missing or blank firstName/lastName on signup', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.10')
      .send({
        firstName: '   ',
        lastName: 'Lovelace',
        email: `invalid-name-${randomUUID()}@example.test`,
        password: 'correct horse battery staple',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('signs up, sets HttpOnly SameSite=Lax cookie, verifies /me, and rejects duplicates', async () => {
    const email = `auth-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ firstName: 'Ada', lastName: 'Lovelace', email, password });

    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.email).toBe(email);
    expect(signupRes.body.user.firstName).toBe('Ada');
    expect(signupRes.body.user.lastName).toBe('Lovelace');
    createdUserIds.push(signupRes.body.user.id as string);

    const rawSetCookie = signupRes.headers['set-cookie'];
    const cookie = extractSessionCookie(rawSetCookie);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');

    const cookiePair = cookie.split(';')[0] ?? '';

    const meRes = await request(app).get('/auth/me').set('Cookie', cookiePair);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(signupRes.body.user.id);
    expect(meRes.body.user.firstName).toBe('Ada');
    expect(meRes.body.user.lastName).toBe('Lovelace');

    const dupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.2')
      .send({ firstName: 'Ada', lastName: 'Lovelace', email, password });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('SIGNUP_FAILED');
  });

  it('returns generic 401 and maintains timing parity between unknown email and wrong password', async () => {
    const email = `timing-${randomUUID()}@example.test`;
    const password = 'strong-password-1234';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.3')
      .send({ firstName: 'Grace', lastName: 'Hopper', email, password });

    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);

    const wrongTimes: number[] = [];
    const unknownTimes: number[] = [];

    for (let i = 0; i < 3; i++) {
      const wrongIp = `10.0.1.${i + 1}`;
      for (const t of buildLoginLockTargets(wrongIp, email)) {
        touchedLockKeys.add(t.key);
      }
      const t0 = performance.now();
      const resWrong = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', wrongIp)
        .send({ email, password: 'wrong-password-1234' });
      wrongTimes.push(performance.now() - t0);
      expect(resWrong.status).toBe(401);
      expect(resWrong.body.error.code).toBe('INVALID_CREDENTIALS');

      const missingIp = `10.0.2.${i + 1}`;
      const missingEmail = `missing-${i}-${randomUUID()}@example.test`;
      for (const t of buildLoginLockTargets(missingIp, missingEmail)) {
        touchedLockKeys.add(t.key);
      }
      const t1 = performance.now();
      const resUnknown = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', missingIp)
        .send({ email: missingEmail, password: 'wrong-password-1234' });
      unknownTimes.push(performance.now() - t1);
      expect(resUnknown.status).toBe(401);
      expect(resUnknown.body.error.code).toBe('INVALID_CREDENTIALS');
    }

    const wrongMed = median(wrongTimes);
    const unknownMed = median(unknownTimes);
    const ratio = unknownMed / wrongMed;
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(1.5);
  });

  it('supports logout, logout-all, and cascading account deletion', async () => {
    const email = `logout-${randomUUID()}@example.test`;
    const password = 'another-strong-password';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.4')
      .send({ firstName: 'Alan', lastName: 'Turing', email, password });

    expect(signupRes.status).toBe(201);
    const userId = signupRes.body.user.id as string;
    createdUserIds.push(userId);

    const cookie1 = extractSessionCookie(signupRes.headers['set-cookie']).split(';')[0] ?? '';

    const login2 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.5')
      .send({ email, password });
    expect(login2.status).toBe(200);
    expect(login2.body.user.firstName).toBe('Alan');
    expect(login2.body.user.lastName).toBe('Turing');
    const cookie2 = extractSessionCookie(login2.headers['set-cookie']).split(';')[0] ?? '';

    const logout1 = await request(app)
      .post('/auth/logout')
      .set('Origin', origin)
      .set('Cookie', cookie1);
    expect(logout1.status).toBe(204);

    const meAfterLogout = await request(app).get('/auth/me').set('Cookie', cookie1);
    expect(meAfterLogout.status).toBe(401);

    const me2StillValid = await request(app).get('/auth/me').set('Cookie', cookie2);
    expect(me2StillValid.status).toBe(200);

    const login3 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.6')
      .send({ email, password });
    const cookie3 = extractSessionCookie(login3.headers['set-cookie']).split(';')[0] ?? '';

    const logoutAll = await request(app)
      .post('/auth/logout-all')
      .set('Origin', origin)
      .set('Cookie', cookie2);
    expect(logoutAll.status).toBe(204);

    const me3AfterAll = await request(app).get('/auth/me').set('Cookie', cookie3);
    expect(me3AfterAll.status).toBe(401);

    const login4 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.0.0.7')
      .send({ email, password });
    const cookie4 = extractSessionCookie(login4.headers['set-cookie']).split(';')[0] ?? '';

    const badDelete = await request(app)
      .delete('/account')
      .set('Origin', origin)
      .set('Cookie', cookie4)
      .send({ confirmEmail: 'wrong@example.test' });
    expect(badDelete.status).toBe(400);
    expect(badDelete.body.error.code).toBe('EMAIL_MISMATCH');

    const delRes = await request(app)
      .delete('/account')
      .set('Origin', origin)
      .set('Cookie', cookie4)
      .send({ confirmEmail: email });
    expect(delRes.status).toBe(204);

    const db = getDb();
    const userRows = await db.select().from(users).where(eq(users.id, userId));
    const sessionRows = await db.select().from(sessions).where(eq(sessions.userId, userId));
    expect(userRows).toHaveLength(0);
    expect(sessionRows).toHaveLength(0);
  });
});
