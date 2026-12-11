import OpenAI from 'openai';
import { getConfig } from '../config.js';
import { logger } from '../log.js';
import type { NumberedSource } from './prompt.js';

export interface StreamGenerationResult {
  mode: 'answer' | 'fallback_passages';
  text: string;
  aborted: boolean;
}

export function buildFallbackPassagesText(sources: NumberedSource[]): string {
  const top = sources.slice(0, 3);
  const lines = [
    'The AI writer is busy right now. Here are the passages that answer your question:',
    '',
  ];
  for (const source of top) {
    const snippet = source.candidate.content.replace(/\s+/g, ' ').trim().slice(0, 320);
    lines.push(`- "${snippet}" [S${source.marker}]`);
  }
  return lines.join('\n');
}

function isUnsupportedParamError(err: unknown, param: string): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const status = (err as { status?: unknown }).status;
  const msg = String((err as { message?: unknown }).message ?? '').toLowerCase();
  return status === 400 && msg.includes(param);
}

function isFallbackEligibleError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return true;
  }
  const status = (err as { status?: unknown }).status;
  const name = String((err as { name?: unknown }).name ?? '');
  if (name === 'AbortError') {
    return false;
  }
  if (typeof status === 'number') {
    return status === 429 || status >= 500;
  }
  return true;
}

export async function streamLlmAnswer(params: {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  sources: NumberedSource[];
  signal?: AbortSignal;
  onToken: (token: string) => void;
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
}): Promise<StreamGenerationResult> {
  const config = getConfig();
  const baseURL = params.llmBaseUrlOverride ?? config.LLM_BASE_URL;
  const apiKey = params.llmApiKeyOverride ?? config.LLM_API_KEY;

  if (config.LLM_PROVIDER === 'groq' && !apiKey && !params.llmBaseUrlOverride) {
    const fallbackText = buildFallbackPassagesText(params.sources);
    params.onToken(fallbackText);
    return { mode: 'fallback_passages', text: fallbackText, aborted: false };
  }

  const client = new OpenAI({
    baseURL,
    apiKey: apiKey || 'ollama',
    timeout: config.LLM_TIMEOUT_MS,
    maxRetries: 1,
  });

  const useReasoningLow = config.LLM_PROVIDER === 'groq' && /gpt-oss/i.test(config.LLM_MODEL);

  const createStream = async (useTemperature: boolean, useReasoningEffort: boolean) =>
    client.chat.completions.create(
      {
        model: config.LLM_MODEL,
        stream: true,
        ...(useTemperature ? { temperature: 0 } : {}),
        ...(useReasoningEffort ? { reasoning_effort: 'low' as const } : {}),
        max_tokens: config.LLM_MAX_OUTPUT_TOKENS,
        messages: params.messages,
      },
      { signal: params.signal },
    );

  try {
    let stream;
    try {
      stream = await createStream(true, useReasoningLow);
    } catch (err) {
      const stripTemp = isUnsupportedParamError(err, 'temperature');
      const stripReasoning = isUnsupportedParamError(err, 'reasoning');
      if (stripTemp || stripReasoning) {
        stream = await createStream(!stripTemp, useReasoningLow && !stripReasoning);
      } else {
        throw err;
      }
    }

    const NOT_FOUND_PREFIX = 'NOT_FOUND';
    let text = '';
    let streamingStarted = false;
    for await (const chunk of stream) {
      if (params.signal?.aborted) {
        return { mode: 'answer', text, aborted: true };
      }
      const delta = chunk.choices[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        text += delta;
        if (streamingStarted) {
          params.onToken(delta);
        } else {
          const lead = text.trimStart();
          if (lead.length === 0) {
            continue;
          }
          const isPotentialPrefix = NOT_FOUND_PREFIX.startsWith(lead) || /^NOT_FOUND\b/.test(lead);
          if (!isPotentialPrefix) {
            streamingStarted = true;
            params.onToken(text);
          }
        }
      }
    }

    if (!streamingStarted && text.length > 0 && !/^NOT_FOUND\b/.test(text.trimStart())) {
      params.onToken(text);
    }

    return { mode: 'answer', text, aborted: false };
  } catch (err) {
    if (params.signal?.aborted) {
      return { mode: 'answer', text: '', aborted: true };
    }
    if (isFallbackEligibleError(err)) {
      logger.warn(
        { status: (err as { status?: unknown }).status },
        'LLM stream failed; switching to fallback_passages',
      );
      const fallbackText = buildFallbackPassagesText(params.sources);
      params.onToken(fallbackText);
      return { mode: 'fallback_passages', text: fallbackText, aborted: false };
    }
    throw err;
  }
}
