import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { authRateLimits } from '../src/db/schema.js';
import {
  buildDeleteAccountLockTargets,
  buildLoginLockTargets,
  buildSignupLockTargets,
} from '../src/http/authLock.js';
import { cleanupTestConnections, deleteTestUsers, getDb } from './helpers.js';

function extractCookiePair(setCookieHeader: string[] | string | undefined): string {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies.find((c) => c.startsWith('lens_session='));
  if (!match) {
    throw new Error('Missing lens_session cookie');
  }
  return match.split(';')[0] ?? '';
}

describe('Incremental auth lock rate limiting', () => {
  const app = createApp();
  const origin = getConfig().WEB_ORIGIN;
  const createdUserIds: string[] = [];
  const touchedKeys = new Set<string>();

  function trackKeys(targets: Array<{ key: string }>) {
    for (const t of targets) {
      touchedKeys.add(t.key);
    }
  }

  afterAll(async () => {
    const db = getDb();
    if (touchedKeys.size > 0) {
      await db.delete(authRateLimits).where(inArray(authRateLimits.key, [...touchedKeys]));
    }
    await deleteTestUsers(createdUserIds);
    await cleanupTestConnections();
  });

  it('never locks on repeated valid logins or validation errors', async () => {
    const email = `valid-only-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';
    const ip = '10.20.0.1';
    trackKeys(buildSignupLockTargets(ip, email));
    trackKeys(buildLoginLockTargets(ip, email));

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ firstName: 'Grace', lastName: 'Hopper', email, password });
    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);

    for (let i = 0; i < 12; i++) {
      const okLogin = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', ip)
        .send({ email, password });
      expect(okLogin.status).toBe(200);
    }

    for (let i = 0; i < 6; i++) {
      const badSchema = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', ip)
        .send({ email, password: '' });
      expect(badSchema.status).toBe(400);
      expect(badSchema.body.error.code).toBe('VALIDATION');
    }

    const stillOk = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password });
    expect(stillOk.status).toBe(200);
  });

  it('escalates login ip_account lock (3 free -> 30s -> 60s -> 300s) and resets on valid login', async () => {
    const email = `escalate-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';
    const ip = '10.20.1.10';
    const targets = buildLoginLockTargets(ip, email);
    trackKeys(buildSignupLockTargets(ip, email));
    trackKeys(targets);

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.20.1.1')
      .send({ firstName: 'Ada', lastName: 'Lovelace', email, password });
    trackKeys(buildSignupLockTargets('10.20.1.1', email));
    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);

    for (let i = 0; i < 2; i++) {
      const res = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', ip)
        .send({ email, password: 'wrong-password-123' });
      expect(res.status).toBe(401);
    }

    const resetLogin = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password });
    expect(resetLogin.status).toBe(200);

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', ip)
        .send({ email, password: 'wrong-password-123' });
      expect(res.status).toBe(401);
    }

    const lock1 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password: 'wrong-password-123' });
    expect(lock1.status).toBe(429);
    expect(lock1.body.error.code).toBe('RATE_LIMITED');
    expect(lock1.body.error.retryAfterSeconds).toBe(30);
    expect(lock1.headers['retry-after']).toBe('30');

    const blockedGood = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password });
    expect(blockedGood.status).toBe(429);

    const db = getDb();
    const ipAccountKey = targets[0]!.key;
    await db
      .update(authRateLimits)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(authRateLimits.key, ipAccountKey));

    const lock2 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password: 'wrong-password-123' });
    expect(lock2.status).toBe(429);
    expect(lock2.body.error.retryAfterSeconds).toBe(60);

    await db
      .update(authRateLimits)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(authRateLimits.key, ipAccountKey));

    const lock3 = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', ip)
      .send({ email, password: 'wrong-password-123' });
    expect(lock3.status).toBe(429);
    expect(lock3.body.error.retryAfterSeconds).toBe(300);
  });

  it('enforces distributed account threshold (8 free -> 60s) across distinct IPs identically for missing emails', async () => {
    const existingEmail = `dist-real-${randomUUID()}@example.test`;
    const missingEmail = `dist-missing-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', '10.20.2.1')
      .send({ firstName: 'Alan', lastName: 'Turing', email: existingEmail, password });
    trackKeys(buildSignupLockTargets('10.20.2.1', existingEmail));
    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);

    for (const targetEmail of [existingEmail, missingEmail]) {
      for (let i = 1; i <= 8; i++) {
        const ip = `10.20.3.${i + (targetEmail === missingEmail ? 50 : 0)}`;
        trackKeys(buildLoginLockTargets(ip, targetEmail));
        const res = await request(app)
          .post('/auth/login')
          .set('Origin', origin)
          .set('X-Forwarded-For', ip)
          .send({ email: targetEmail, password: 'wrong-password-999' });
        expect(res.status).toBe(401);
      }

      const ninthIp = `10.20.4.${targetEmail === missingEmail ? 2 : 1}`;
      trackKeys(buildLoginLockTargets(ninthIp, targetEmail));
      const lockRes = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', ninthIp)
        .send({ email: targetEmail, password: 'wrong-password-999' });
      expect(lockRes.status).toBe(429);
      expect(lockRes.body.error.retryAfterSeconds).toBe(60);
    }
  });

  it('enforces IP credential-spraying threshold (15 free -> 60s) without locking target accounts from clean IPs', async () => {
    const attackerIp = '10.20.5.99';
    const cleanIp = '10.20.5.100';
    const victimEmail = `victim-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';

    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', cleanIp)
      .send({ firstName: 'Ada', lastName: 'Victim', email: victimEmail, password });
    trackKeys(buildSignupLockTargets(cleanIp, victimEmail));
    trackKeys(buildLoginLockTargets(cleanIp, victimEmail));
    expect(signupRes.status).toBe(201);
    createdUserIds.push(signupRes.body.user.id as string);

    for (let i = 0; i < 15; i++) {
      const sprayEmail = `spray-${i}-${randomUUID()}@example.test`;
      trackKeys(buildLoginLockTargets(attackerIp, sprayEmail));
      const res = await request(app)
        .post('/auth/login')
        .set('Origin', origin)
        .set('X-Forwarded-For', attackerIp)
        .send({ email: sprayEmail, password: 'wrong-password-000' });
      expect(res.status).toBe(401);
    }

    trackKeys(buildLoginLockTargets(attackerIp, victimEmail));
    const lockedSpray = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', attackerIp)
      .send({ email: victimEmail, password: 'wrong-password-000' });
    expect(lockedSpray.status).toBe(429);
    expect(lockedSpray.body.error.retryAfterSeconds).toBe(60);

    const cleanLogin = await request(app)
      .post('/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', cleanIp)
      .send({ email: victimEmail, password });
    expect(cleanLogin.status).toBe(200);
  });

  it('incrementally locks repeated duplicate signup probes and failed delete-account confirmations', async () => {
    const email = `probe-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';
    const signupIp = '10.20.6.1';
    const deleteIp = '10.20.6.2';

    trackKeys(buildSignupLockTargets(signupIp, email));
    const signupRes = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', signupIp)
      .send({ firstName: 'Maya', lastName: 'Lin', email, password });
    expect(signupRes.status).toBe(201);
    const userId = signupRes.body.user.id as string;
    createdUserIds.push(userId);
    const cookiePair = extractCookiePair(signupRes.headers['set-cookie']);

    for (let i = 0; i < 3; i++) {
      const dupRes = await request(app)
        .post('/auth/signup')
        .set('Origin', origin)
        .set('X-Forwarded-For', signupIp)
        .send({ firstName: 'Maya', lastName: 'Lin', email, password });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('SIGNUP_FAILED');
    }

    const dupLocked = await request(app)
      .post('/auth/signup')
      .set('Origin', origin)
      .set('X-Forwarded-For', signupIp)
      .send({ firstName: 'Maya', lastName: 'Lin', email, password });
    expect(dupLocked.status).toBe(429);
    expect(dupLocked.body.error.retryAfterSeconds).toBe(30);

    trackKeys(buildDeleteAccountLockTargets(userId, deleteIp));
    for (let i = 0; i < 3; i++) {
      const badDel = await request(app)
        .delete('/account')
        .set('Origin', origin)
        .set('X-Forwarded-For', deleteIp)
        .set('Cookie', cookiePair)
        .send({ confirmEmail: 'wrong@example.test' });
      expect(badDel.status).toBe(400);
      expect(badDel.body.error.code).toBe('EMAIL_MISMATCH');
    }

    const delLocked = await request(app)
      .delete('/account')
      .set('Origin', origin)
      .set('X-Forwarded-For', deleteIp)
      .set('Cookie', cookiePair)
      .send({ confirmEmail: 'wrong@example.test' });
    expect(delLocked.status).toBe(429);
    expect(delLocked.body.error.retryAfterSeconds).toBe(30);

    const blockedGoodDelete = await request(app)
      .delete('/account')
      .set('Origin', origin)
      .set('X-Forwarded-For', deleteIp)
      .set('Cookie', cookiePair)
      .send({ confirmEmail: email });
    expect(blockedGoodDelete.status).toBe(429);
  });
});
