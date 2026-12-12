export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_PDF_PAGES = 300;
export const MAX_DOCUMENTS_PER_USER = 50;
export const MAX_TOTAL_BYTES_PER_USER = 100 * 1024 * 1024;
export const MAX_QUESTION_LENGTH = 2000;
export const MAX_SCOPE_DOCUMENTS = 20;
export const MAX_TITLE_LENGTH = 120;
export const MAX_NAME_LENGTH = 60;
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const APP_VERSION = '0.0.1';

export const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
] as const;

export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md'] as const;

export const RATE_LIMITS = {
  signupPerHour: 5,
  loginPer15Min: 10,
  uploadPerHour: 20,
  askPerMinute: 15,
  askPerDay: 150,
  globalPerMinute: 300,
} as const;
