import { createServer, type IncomingMessage, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetConfigForTests } from '../src/config.js';
import { streamLlmAnswer } from '../src/rag/generate.js';
import type { NumberedSource } from '../src/rag/prompt.js';

const mockSources: NumberedSource[] = [
  {
    marker: 1,
    candidate: {
      chunkId: '00000000-0000-4000-8000-000000000001',
      documentId: '00000000-0000-4000-8000-000000000011',
      documentTitle: 'Leave Policy',
      versionId: '00000000-0000-4000-8000-000000000021',
      versionNo: 1,
      kind: 'text',
      headingPath: 'Leave',
      pageFrom: 1,
      pageTo: 1,
      content: 'Full-time staff receive 24 days of annual leave.',
      embedText:
        'Document: Leave Policy | Section: Leave | Page 1\nFull-time staff receive 24 days of annual leave.',
      tokenCount: 20,
      rrfScore: 0.03,
      rerankScore: 0.95,
    },
  },
];

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

describe('streamLlmAnswer parameter fallback and rate-limit handling', () => {
  let server: Server;
  let baseUrl = '';
  let mode: 'strip_reasoning' | 'rate_limit' | 'not_found' | 'not_prefix_answer' =
    'strip_reasoning';
  let seenBodies: Array<Record<string, unknown>> = [];

  const prevProvider = process.env.LLM_PROVIDER;
  const prevModel = process.env.LLM_MODEL;

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const body = await readJsonBody(req);
      seenBodies.push(body);

      if (mode === 'rate_limit') {
        res.statusCode = 429;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { message: 'Too many requests' } }));
        return;
      }

      if ('reasoning_effort' in body) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { message: 'Unsupported parameter: reasoning_effort' } }));
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      if (mode === 'not_found') {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'NOT_' } }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'FOUND' } }] })}\n\n`);
      } else if (mode === 'not_prefix_answer') {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'No' } }] })}\n\n`);
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: ' penalty applies [S1].' } }] })}\n\n`,
        );
      } else {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'Employees get 24 days [S1].' } }] })}\n\n`,
        );
      }
      res.write('data: [DONE]\n\n');
      res.end();
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind stub server');
    }
    baseUrl = `http://127.0.0.1:${addr.port}/v1`;
  });

  beforeEach(() => {
    seenBodies = [];
    process.env.LLM_PROVIDER = 'groq';
    process.env.LLM_MODEL = 'openai/gpt-oss-120b';
    resetConfigForTests();
  });

  afterAll(async () => {
    process.env.LLM_PROVIDER = prevProvider;
    process.env.LLM_MODEL = prevModel;
    resetConfigForTests();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('retries without reasoning_effort when provider rejects it with HTTP 400', async () => {
    mode = 'strip_reasoning';
    const tokens: string[] = [];

    const res = await streamLlmAnswer({
      messages: [{ role: 'user', content: 'Summarize leave policy' }],
      sources: mockSources,
      onToken: (t) => tokens.push(t),
      llmBaseUrlOverride: baseUrl,
      llmApiKeyOverride: 'test-key',
    });

    expect(res.mode).toBe('answer');
    expect(res.aborted).toBe(false);
    expect(res.text).toBe('Employees get 24 days [S1].');
    expect(tokens.join('')).toBe('Employees get 24 days [S1].');
    expect(seenBodies).toHaveLength(2);
    expect(seenBodies[0]?.reasoning_effort).toBe('low');
    expect(seenBodies[1]?.reasoning_effort).toBeUndefined();
    expect(seenBodies[1]?.temperature).toBe(0);
  });

  it('switches to fallback_passages when upstream returns HTTP 429', async () => {
    mode = 'rate_limit';
    const tokens: string[] = [];

    const res = await streamLlmAnswer({
      messages: [{ role: 'user', content: 'Summarize leave policy' }],
      sources: mockSources,
      onToken: (t) => tokens.push(t),
      llmBaseUrlOverride: baseUrl,
      llmApiKeyOverride: 'test-key',
    });

    expect(res.mode).toBe('fallback_passages');
    expect(res.text).toContain('Full-time staff receive 24 days of annual leave.');
    expect(res.text).toContain('[S1]');
    expect(tokens.join('')).toBe(res.text);
  });

  it('suppresses NOT_FOUND tokens while streaming normal answers starting with N', async () => {
    mode = 'not_found';
    const nfTokens: string[] = [];
    const nfRes = await streamLlmAnswer({
      messages: [{ role: 'user', content: 'Unknown fact' }],
      sources: mockSources,
      onToken: (t) => nfTokens.push(t),
      llmBaseUrlOverride: baseUrl,
      llmApiKeyOverride: 'test-key',
    });

    expect(nfRes.text).toBe('NOT_FOUND');
    expect(nfTokens).toEqual([]);

    mode = 'not_prefix_answer';
    const ansTokens: string[] = [];
    const ansRes = await streamLlmAnswer({
      messages: [{ role: 'user', content: 'Any penalty?' }],
      sources: mockSources,
      onToken: (t) => ansTokens.push(t),
      llmBaseUrlOverride: baseUrl,
      llmApiKeyOverride: 'test-key',
    });

    expect(ansRes.text).toBe('No penalty applies [S1].');
    expect(ansTokens.join('')).toBe('No penalty applies [S1].');
  });
});
