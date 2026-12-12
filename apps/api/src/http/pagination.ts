import { z } from 'zod';
import { AppError } from './errors.js';

const TimestampCursorSchema = z.object({
  ts: z.string().datetime(),
  id: z.string().uuid(),
});

export function encodeTimestampCursor(ts: Date, id: string): string {
  return Buffer.from(JSON.stringify({ ts: ts.toISOString(), id }), 'utf8').toString('base64url');
}

export function decodeTimestampCursor(raw: string): { timestamp: Date; id: string } {
  try {
    const decoded = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as unknown;
    const parsed = TimestampCursorSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION', 'Invalid pagination cursor.');
    }
    return {
      timestamp: new Date(parsed.data.ts),
      id: parsed.data.id,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(400, 'VALIDATION', 'Invalid pagination cursor.');
  }
}
