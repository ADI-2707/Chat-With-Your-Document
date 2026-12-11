import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  type PreTrainedModel,
  type PreTrainedTokenizer,
} from '@huggingface/transformers';
import { getConfig } from '../config.js';
import { configureTransformersEnv } from '../ingest/modelsEnv.js';
import type { RetrievedCandidate } from './retrieve.js';

export interface RerankedCandidate extends RetrievedCandidate {
  rerankScore: number;
}

let rerankerPromise: Promise<{
  tokenizer: PreTrainedTokenizer;
  model: PreTrainedModel;
}> | null = null;
let rerankerLoaded = false;

export function isRerankerLoaded(): boolean {
  return rerankerLoaded;
}

export function getReranker(): Promise<{
  tokenizer: PreTrainedTokenizer;
  model: PreTrainedModel;
}> {
  if (!rerankerPromise) {
    configureTransformersEnv();
    const modelId = getConfig().RERANK_MODEL;
    rerankerPromise = Promise.all([
      AutoTokenizer.from_pretrained(modelId),
      AutoModelForSequenceClassification.from_pretrained(modelId, { dtype: 'q8' }),
    ]).then(([tokenizer, model]) => {
      rerankerLoaded = true;
      return { tokenizer, model };
    });
  }
  return rerankerPromise;
}

export async function rerankCandidates(
  query: string,
  candidates: RetrievedCandidate[],
): Promise<RerankedCandidate[]> {
  if (candidates.length === 0) {
    return [];
  }

  const { tokenizer, model } = await getReranker();
  const queries = new Array<string>(candidates.length).fill(query);
  const passages = candidates.map((c) => c.embedText);

  const inputs = tokenizer(queries, {
    text_pair: passages,
    padding: true,
    truncation: true,
    max_length: 512,
  }) as Record<string, unknown>;

  const output = (await model(inputs)) as { logits: { tolist: () => number[][] } };
  const rawLogits = output.logits.tolist();

  const scored: RerankedCandidate[] = candidates.map((candidate, index) => {
    const logit = rawLogits[index]?.[0] ?? -20;
    const rerankScore = 1 / (1 + Math.exp(-logit));
    return {
      ...candidate,
      rerankScore,
    };
  });

  scored.sort((a, b) => b.rerankScore - a.rerankScore);
  return scored;
}
