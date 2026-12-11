import { createHash } from 'node:crypto';
import path from 'node:path';
import { ERROR_MESSAGES, MAX_TITLE_LENGTH } from '@lens/shared';
import { fileTypeFromBuffer } from 'file-type';
import { AppError } from '../http/errors.js';

export type SupportedMime =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | 'text/plain'
  | 'text/markdown';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function isValidUtf8WithoutNul(buffer: Buffer): boolean {
  if (buffer.includes(0)) {
    return false;
  }
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoder.decode(buffer);
    return true;
  } catch {
    return false;
  }
}

function zipContainsWordDocumentXml(buffer: Buffer): boolean {
  return buffer.includes(Buffer.from('word/document.xml', 'utf8'));
}

export async function detectValidatedFileType(
  buffer: Buffer,
  originalName: string,
): Promise<SupportedMime> {
  if (buffer.length === 0) {
    throw new AppError(415, 'UNSUPPORTED_TYPE', ERROR_MESSAGES.UNSUPPORTED_TYPE);
  }

  const detected = await fileTypeFromBuffer(buffer);
  const ext = path.extname(originalName).toLowerCase();

  if (detected) {
    if (detected.mime === 'application/pdf') {
      return 'application/pdf';
    }
    if (detected.mime === DOCX_MIME) {
      return DOCX_MIME;
    }
    if (
      detected.mime === 'application/zip' &&
      ext === '.docx' &&
      zipContainsWordDocumentXml(buffer)
    ) {
      return DOCX_MIME;
    }
    throw new AppError(415, 'UNSUPPORTED_TYPE', ERROR_MESSAGES.UNSUPPORTED_TYPE);
  }

  if ((ext === '.txt' || ext === '.md') && isValidUtf8WithoutNul(buffer)) {
    return ext === '.md' ? 'text/markdown' : 'text/plain';
  }

  throw new AppError(415, 'UNSUPPORTED_TYPE', ERROR_MESSAGES.UNSUPPORTED_TYPE);
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += input[i];
    }
  }
  return out;
}

export function sanitizeFileName(rawName: string): string {
  const base = stripControlChars(path.basename(rawName)).trim();
  const safe = base.length > 0 ? base : 'document';
  return safe.slice(0, MAX_TITLE_LENGTH);
}

export function stripKnownExtension(fileName: string): string {
  return fileName.replace(/\.(pdf|docx|txt|md)$/i, '').trim() || 'document';
}

export function normalizeTitleKey(fileName: string): string {
  const base = stripKnownExtension(fileName).toLowerCase();
  let normalized = base.replace(/[_\-\s]+/g, ' ').trim();
  let previous = '';
  while (normalized !== previous) {
    previous = normalized;
    normalized = normalized.replace(/(?:\s+(?:v\d+|final|copy)|\(\d+\))$/i, '').trim();
  }
  const key = normalized.replace(/\s+/g, '-');
  return key.length > 0 ? key : 'document';
}

export function computeSha256(buffer: Buffer): Buffer {
  return createHash('sha256').update(buffer).digest();
}
