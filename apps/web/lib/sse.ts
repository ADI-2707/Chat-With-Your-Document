import {
  ApiErrorBodySchema,
  ERROR_MESSAGES,
  SseErrorEventSchema,
  SseFinalEventSchema,
  SseSourcesEventSchema,
  SseStatusEventSchema,
  SseTokenEventSchema,
  type ErrorCode,
  type SseErrorEvent,
  type SseFinalEvent,
  type SseSourceItem,
  type SseStatusEvent,
  type SseTokenEvent,
} from '@lens/shared';
import { ApiError } from './api';

export interface StreamQuestionParams {
  conversationId: string;
  content: string;
  documentIds?: string[];
  signal?: AbortSignal;
  onStatus?: (evt: SseStatusEvent) => void;
  onSources?: (sources: SseSourceItem[]) => void;
  onToken?: (evt: SseTokenEvent) => void;
  onFinal?: (evt: SseFinalEvent) => void;
  onError?: (evt: SseErrorEvent) => void;
}

export async function streamChatQuestion(params: StreamQuestionParams): Promise<void> {
  const response = await fetch(`/api/conversations/${params.conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    signal: params.signal,
    body: JSON.stringify({
      content: params.content,
      ...(params.documentIds && params.documentIds.length > 0
        ? { documentIds: params.documentIds }
        : {}),
    }),
  });

  if (response.status === 401) {
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
    throw new ApiError(401, 'UNAUTHENTICATED', ERROR_MESSAGES.UNAUTHENTICATED);
  }

  if (!response.ok) {
    let parsedJson: unknown = null;
    try {
      parsedJson = await response.json();
    } catch {
      parsedJson = null;
    }
    const parsedErr = ApiErrorBodySchema.safeParse(parsedJson);
    if (parsedErr.success) {
      const code = parsedErr.data.error.code;
      throw new ApiError(
        response.status,
        code,
        parsedErr.data.error.message ||
          ERROR_MESSAGES[code as ErrorCode] ||
          ERROR_MESSAGES.INTERNAL,
        parsedErr.data.error.requestId,
      );
    }
    throw new ApiError(response.status, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
  }

  if (!response.body) {
    throw new ApiError(500, 'INTERNAL', 'Empty stream response.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchBlock = (block: string) => {
    const trimmed = block.trim();
    if (!trimmed || trimmed.startsWith(':')) {
      return;
    }
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) {
        continue;
      }
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) {
      return;
    }
    const rawData = dataLines.join('\n');
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData) as unknown;
    } catch {
      return;
    }

    if (eventName === 'status') {
      const res = SseStatusEventSchema.safeParse(parsed);
      if (res.success) {
        params.onStatus?.(res.data);
      }
    } else if (eventName === 'sources') {
      const res = SseSourcesEventSchema.safeParse(parsed);
      if (res.success) {
        params.onSources?.(res.data);
      }
    } else if (eventName === 'token') {
      const res = SseTokenEventSchema.safeParse(parsed);
      if (res.success) {
        params.onToken?.(res.data);
      }
    } else if (eventName === 'final') {
      const res = SseFinalEventSchema.safeParse(parsed);
      if (res.success) {
        params.onFinal?.(res.data);
      }
    } else if (eventName === 'error') {
      const res = SseErrorEventSchema.safeParse(parsed);
      if (res.success) {
        params.onError?.(res.data);
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      if (buffer.trim()) {
        dispatchBlock(buffer);
      }
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    let separatorIndex = buffer.indexOf('\n\n');
    while (separatorIndex !== -1) {
      const block = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      dispatchBlock(block);
      separatorIndex = buffer.indexOf('\n\n');
    }
  }
}
