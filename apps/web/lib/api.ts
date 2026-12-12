import {
  ApiErrorBodySchema,
  ERROR_MESSAGES,
  type ChangePasswordInput,
  type ConversationDetail,
  type DeleteAccountInput,
  type DocumentDetail,
  type DocumentListItem,
  type ErrorCode,
  type LoginInput,
  type PaginatedConversations,
  type PaginatedDocuments,
  type PaginatedMessages,
  type SignupInput,
  type UploadMode,
  type UploadResponse,
  type UserDto,
} from '@lens/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  options: { skipUnauthorizedRedirect?: boolean } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (response.status === 401 && !options.skipUnauthorizedRedirect) {
    unauthorizedHandler?.();
    if (
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/login') &&
      !window.location.pathname.startsWith('/signup')
    ) {
      window.location.assign('/login');
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsedJson: unknown = null;
  if (text) {
    try {
      parsedJson = JSON.parse(text) as unknown;
    } catch {
      parsedJson = null;
    }
  }

  if (!response.ok) {
    const rawHeader = response.headers.get('Retry-After');
    const headerRetry = rawHeader ? Number.parseInt(rawHeader, 10) : NaN;
    const headerRetrySeconds =
      Number.isFinite(headerRetry) && headerRetry > 0 ? headerRetry : undefined;

    const parsedErr = ApiErrorBodySchema.safeParse(parsedJson);
    if (parsedErr.success) {
      const code = parsedErr.data.error.code;
      const fallbackMsg = ERROR_MESSAGES[code as ErrorCode] ?? parsedErr.data.error.message;
      throw new ApiError(
        response.status,
        code,
        parsedErr.data.error.message || fallbackMsg,
        parsedErr.data.error.requestId,
        parsedErr.data.error.retryAfterSeconds ?? headerRetrySeconds,
      );
    }
    throw new ApiError(
      response.status,
      'INTERNAL',
      ERROR_MESSAGES.INTERNAL,
      undefined,
      headerRetrySeconds,
    );
  }

  return parsedJson as T;
}

export const authApi = {
  me: () => apiFetch<{ user: UserDto }>('/auth/me', {}, { skipUnauthorizedRedirect: true }),
  signup: (input: SignupInput) =>
    apiFetch<{ user: UserDto }>(
      '/auth/signup',
      { method: 'POST', body: JSON.stringify(input) },
      { skipUnauthorizedRedirect: true },
    ),
  login: (input: LoginInput) =>
    apiFetch<{ user: UserDto }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(input) },
      { skipUnauthorizedRedirect: true },
    ),
  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
  logoutAll: () => apiFetch<void>('/auth/logout-all', { method: 'POST' }),
};

export const accountApi = {
  changePassword: (input: ChangePasswordInput) =>
    apiFetch<void>('/account/password', { method: 'POST', body: JSON.stringify(input) }),
  deleteAccount: (input: DeleteAccountInput) =>
    apiFetch<void>('/account', { method: 'DELETE', body: JSON.stringify(input) }),
};

export const documentsApi = {
  list: () => apiFetch<DocumentListItem[]>('/documents'),
  listPage: (params?: { cursor?: string | null; limit?: number }) => {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) {
      search.set('limit', String(params.limit));
    }
    if (params?.cursor) {
      search.set('cursor', params.cursor);
    }
    const qs = search.toString();
    return apiFetch<PaginatedDocuments>(`/documents/page${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => apiFetch<DocumentDetail>(`/documents/${id}`),
  rename: (id: string, title: string) =>
    apiFetch<DocumentDetail>(`/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),
  retry: (id: string, versionId: string) =>
    apiFetch<void>(`/documents/${id}/versions/${versionId}/retry`, { method: 'POST' }),
  remove: (id: string) => apiFetch<void>(`/documents/${id}`, { method: 'DELETE' }),
  upload: (
    file: File,
    mode: UploadMode,
    documentId: string | undefined,
    onProgress?: (percent: number) => void,
  ): Promise<UploadResponse> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', mode);
      if (documentId) {
        formData.append('documentId', documentId);
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/documents');
      xhr.withCredentials = true;

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status === 401) {
          unauthorizedHandler?.();
          if (typeof window !== 'undefined') {
            window.location.assign('/login');
          }
        }
        let body: unknown = null;
        try {
          body = xhr.responseText ? (JSON.parse(xhr.responseText) as unknown) : null;
        } catch {
          body = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as UploadResponse);
          return;
        }
        const parsedErr = ApiErrorBodySchema.safeParse(body);
        if (parsedErr.success) {
          reject(
            new ApiError(
              xhr.status,
              parsedErr.data.error.code,
              parsedErr.data.error.message,
              parsedErr.data.error.requestId,
            ),
          );
          return;
        }
        reject(new ApiError(xhr.status, 'INTERNAL', ERROR_MESSAGES.INTERNAL));
      });

      xhr.addEventListener('error', () => {
        reject(new ApiError(0, 'INTERNAL', 'Network error while uploading file.'));
      });

      xhr.send(formData);
    });
  },
};

export const conversationsApi = {
  list: (params?: { cursor?: string | null; limit?: number }) => {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) {
      search.set('limit', String(params.limit));
    }
    if (params?.cursor) {
      search.set('cursor', params.cursor);
    }
    const qs = search.toString();
    return apiFetch<PaginatedConversations>(`/conversations${qs ? `?${qs}` : ''}`);
  },
  create: () => apiFetch<{ id: string }>('/conversations', { method: 'POST', body: '{}' }),
  get: (id: string, params?: { limit?: number }) => {
    const qs = params?.limit !== undefined ? `?limit=${params.limit}` : '';
    return apiFetch<ConversationDetail>(`/conversations/${id}${qs}`);
  },
  listMessages: (id: string, params?: { before?: string | null; limit?: number }) => {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) {
      search.set('limit', String(params.limit));
    }
    if (params?.before) {
      search.set('before', params.before);
    }
    const qs = search.toString();
    return apiFetch<PaginatedMessages>(`/conversations/${id}/messages${qs ? `?${qs}` : ''}`);
  },
  remove: (id: string) => apiFetch<void>(`/conversations/${id}`, { method: 'DELETE' }),
};
