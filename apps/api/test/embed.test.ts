import { describe, expect, it } from 'vitest';
import { embedPassages, embedQuery, isEmbedderLoaded } from '../src/ingest/embed.js';

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return dot;
}

describe('Local BGE-small embedder with CLS pooling', () => {
  it('produces 384-dim normalized vectors and separates paraphrases from unrelated text', async () => {
    const queryVec = await embedQuery('How many annual leave days do full-time staff receive?');
    expect(queryVec).toHaveLength(384);
    expect(isEmbedderLoaded()).toBe(true);

    const [paraphraseVec, unrelatedVec] = await embedPassages([
      'Full-time employees are entitled to 24 days of paid annual leave per calendar year.',
      'Server room cooling condensers are inspected quarterly on Sunday evenings.',
    ]);

    if (!paraphraseVec || !unrelatedVec) {
      throw new Error('Expected two passage embeddings');
    }

    const simRelevant = cosineSimilarity(queryVec, paraphraseVec);
    const simUnrelated = cosineSimilarity(queryVec, unrelatedVec);

    expect(simRelevant).toBeGreaterThan(0.7);
    expect(simUnrelated).toBeLessThan(0.5);
  });
});
