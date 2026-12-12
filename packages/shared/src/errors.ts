import { z } from 'zod';

export const ERROR_CODES = [
  'VALIDATION',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'SIGNUP_FAILED',
  'BAD_ORIGIN',
  'NOT_FOUND',
  'DUPLICATE_FILE',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_TYPE',
  'LIMIT_REACHED',
  'RATE_LIMITED',
  'VERSION_NOT_FAILED',
  'EMAIL_MISMATCH',
  'INVALID_PASSWORD',
  'PDF_ENCRYPTED',
  'PDF_CORRUPT',
  'TOO_MANY_PAGES',
  'SCANNED_PDF',
  'EMPTY_DOCUMENT',
  'PARSE_FAILED',
  'INTERNAL',
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: 'Please check the highlighted fields and try again.',
  UNAUTHENTICATED: 'Please sign in to continue.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  SIGNUP_FAILED: "Couldn't create account with that email.",
  BAD_ORIGIN: 'Request origin is not allowed.',
  NOT_FOUND: 'The requested item was not found.',
  DUPLICATE_FILE: "You've already uploaded this file.",
  FILE_TOO_LARGE: 'File exceeds the 15 MB upload limit.',
  UNSUPPORTED_TYPE: 'Only PDF, DOCX, TXT, and MD files are supported.',
  LIMIT_REACHED: 'You have reached your document or storage limit.',
  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
  VERSION_NOT_FAILED: 'Only failed versions can be retried.',
  EMAIL_MISMATCH: 'The entered email does not match your account email.',
  INVALID_PASSWORD: 'Current password is incorrect.',
  PDF_ENCRYPTED: 'This PDF is password-protected and cannot be read.',
  PDF_CORRUPT: 'This PDF appears damaged or unreadable.',
  TOO_MANY_PAGES: 'This PDF exceeds the 300-page limit.',
  SCANNED_PDF: "This PDF is scanned images. Text recognition (OCR) isn't supported yet.",
  EMPTY_DOCUMENT: 'No readable text was found in this document.',
  PARSE_FAILED: 'Failed to process this document.',
  INTERNAL: 'Something went wrong on our side. Please try again.',
};

export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    requestId: z.string().optional(),
    retryAfterSeconds: z.number().int().positive().optional(),
  }),
});

export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
