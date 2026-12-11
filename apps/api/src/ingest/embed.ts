import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { getConfig } from '../config.js';
import { configureTransformersEnv } from './modelsEnv.js';

const EMBED_BATCH_SIZE = 16;
const BGE_QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

let embedderPromise: Promise<FeatureExtractionPipeline> | null = null;
let embedderLoaded = false;

export function isEmbedderLoaded(): boolean {
  return embedderLoaded;
}

export function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!embedderPromise) {
    configureTransformersEnv();
    embedderPromise = pipeline('feature-extraction', getConfig().EMBED_MODEL, {
      dtype: 'q8',
    }).then((instance) => {
      embedderLoaded = true;
      return instance;
    });
  }
  return embedderPromise;
}

export async function embedPassages(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }
  const embedder = await getEmbedder();
  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const out = await embedder(batch, { pooling: 'cls', normalize: true });
    const rows = out.tolist() as number[][];
    for (const row of rows) {
      vectors.push(row);
    }
  }

  return vectors;
}

export async function embedQuery(query: string): Promise<number[]> {
  const results = await embedPassages([`${BGE_QUERY_PREFIX}${query}`]);
  const vec = results[0];
  if (!vec) {
    throw new Error('Failed to compute query embedding');
  }
  return vec;
}
