import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword, verifyPasswordOrDummy } from '../src/auth/passwords.js';

describe('Argon2id password hashing', () => {
  it('hashes with argon2id and verifies valid passwords', async () => {
    const hashed = await hashPassword('correct horse battery staple');
    expect(hashed.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hashed, 'correct horse battery staple')).toBe(true);
    expect(await verifyPassword(hashed, 'wrong password')).toBe(false);
  });

  it('returns false for null hash via dummy verification', async () => {
    const result = await verifyPasswordOrDummy(null, 'some-password');
    expect(result).toBe(false);
  });
});
