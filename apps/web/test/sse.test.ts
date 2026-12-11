import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { streamChatQuestion } from '@/lib/sse';

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const VER_ID = '22222222-2222-4222-8222-222222222222';
const CONV_ID = '33333333-3333-4333-8333-333333333333';
const MSG_ID = '44444444-4444-4444-8444-444444444444';
const CIT_ID = '55555555-5555-4555-8555-555555555555';

describe('streamChatQuestion', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('parses chunked SSE status, sources, tokens, and final payloads', async () => {
    const encoder = new TextEncoder();
    const finalPayload = {
      messageId: MSG_ID,
      kind: 'answer',
      content: 'Summary [S1].',
      citations: [
        {
          id: CIT_ID,
          marker: 1,
          documentId: DOC_ID,
          versionId: VER_ID,
          chunkId: null,
          documentTitle: 'Brief',
          versionNo: 1,
          pageFrom: 1,
          pageTo: 1,
          snippet: 'Core summary text.',
        },
      ],
      unverifiedSentences: [],
    };

    const chunks = [
      ': heartbeat\n\nevent: status\ndata: {"stage":"searching"}\n\n',
      `event: sources\ndata: [{"marker":1,"documentId":"${DOC_ID}","title":"Brief","versionNo":1,"pageFrom":1,"pageTo":1}]\n\n`,
      'event: token\ndata: {"t":"Summary "}\n\nevent: tok',
      `en\ndata: {"t":"[S1]."}\n\nevent: final\ndata: ${JSON.stringify(finalPayload)}\n\n`,
    ];

    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    globalThis.fetch = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));

    const stages: string[] = [];
    const tokens: string[] = [];
    let sourceCount = 0;
    let finalKind = '';

    await streamChatQuestion({
      conversationId: CONV_ID,
      content: 'Summarize this document',
      documentIds: [DOC_ID],
      onStatus: (evt) => stages.push(evt.stage),
      onSources: (items) => {
        sourceCount = items.length;
      },
      onToken: (evt) => tokens.push(evt.t),
      onFinal: (evt) => {
        finalKind = evt.kind;
      },
    });

    expect(stages).toEqual(['searching']);
    expect(sourceCount).toBe(1);
    expect(tokens.join('')).toBe('Summary [S1].');
    expect(finalKind).toBe('answer');
  });

  it('throws ApiError on structured HTTP errors', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'RATE_LIMITED', message: 'Daily limit reached.' },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      streamChatQuestion({
        conversationId: CONV_ID,
        content: 'Summarize this document',
      }),
    ).rejects.toThrowError(ApiError);
  });
});
