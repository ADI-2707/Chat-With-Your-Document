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
export const APP_VERSION = '1.1.3'; // x-release-please-version

export const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
] as const;

export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md'] as const;

export interface AuthLockPolicy {
  readonly freeAttempts: number;
  readonly decaySeconds: number;
  readonly lockSeconds: readonly number[];
}

export const AUTH_LOCK_POLICIES = {
  loginIpAccount: {
    freeAttempts: 3,
    decaySeconds: 3600,
    lockSeconds: [30, 60, 300, 900, 1800, 3600],
  },
  loginAccount: {
    freeAttempts: 8,
    decaySeconds: 3600,
    lockSeconds: [60, 300, 900, 1800, 3600],
  },
  loginIp: {
    freeAttempts: 15,
    decaySeconds: 3600,
    lockSeconds: [60, 300, 900, 3600],
  },
  signupIpAccount: {
    freeAttempts: 3,
    decaySeconds: 3600,
    lockSeconds: [30, 60, 300, 900, 1800, 3600],
  },
  signupIp: {
    freeAttempts: 10,
    decaySeconds: 3600,
    lockSeconds: [60, 300, 900, 3600],
  },
  deleteAccountUser: {
    freeAttempts: 3,
    decaySeconds: 3600,
    lockSeconds: [30, 60, 300, 900, 1800, 3600],
  },
  deleteAccountIp: {
    freeAttempts: 10,
    decaySeconds: 3600,
    lockSeconds: [60, 300, 900, 3600],
  },
  changePasswordUser: {
    freeAttempts: 3,
    decaySeconds: 3600,
    lockSeconds: [30, 60, 300, 900, 1800, 3600],
  },
  changePasswordIp: {
    freeAttempts: 10,
    decaySeconds: 3600,
    lockSeconds: [60, 300, 900, 3600],
  },
} as const satisfies Record<string, AuthLockPolicy>;

export const RATE_LIMITS = {
  signupPerHour: 5,
  loginPer15Min: 10,
  uploadPerHour: 20,
  askPerMinute: 15,
  askPerDay: 150,
  globalPerMinute: 300,
} as const;
