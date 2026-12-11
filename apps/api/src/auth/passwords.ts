import { hash, hashSync, verify } from '@node-rs/argon2';

const ARGON2_OPTIONS = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const DUMMY_HASH = hashSync('lens-dummy-timing-password-value', ARGON2_OPTIONS);

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(storedHash: string, candidate: string): Promise<boolean> {
  try {
    return await verify(storedHash, candidate, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

export async function verifyPasswordOrDummy(
  storedHash: string | null,
  candidate: string,
): Promise<boolean> {
  if (!storedHash) {
    await verifyPassword(DUMMY_HASH, candidate);
    return false;
  }
  return verifyPassword(storedHash, candidate);
}
