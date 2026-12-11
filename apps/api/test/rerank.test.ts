import { describe, expect, it } from 'vitest';
import { evaluateEvidenceGate } from '../src/rag/gate.js';
import { isRerankerLoaded, rerankCandidates } from '../src/rag/rerank.js';
import type { RetrievedCandidate } from '../src/rag/retrieve.js';

function makeCandidate(id: string, text: string): RetrievedCandidate {
  return {
    chunkId: id,
    documentId: '00000000-0000-4000-8000-000000000001',
    documentTitle: 'Leave Policy',
    versionId: '00000000-0000-4000-8000-000000000002',
    versionNo: 1,
    kind: 'text',
    headingPath: 'Leave',
    pageFrom: 6,
    pageTo: 6,
    content: text,
    embedText: `Document: Leave Policy | Section: Leave | Page 6\n${text}`,
    tokenCount: 25,
    rrfScore: 0.02,
  };
}

describe('Cross-encoder reranker and evidence gate', () => {
  it('ranks relevant passages high and rejects weak evidence below threshold', async () => {
    const scored = await rerankCandidates('How many annual leave days do full-time staff get?', [
      makeCandidate('c1', 'Server cooling checks occur every Sunday.'),
      makeCandidate('c2', 'Full-time employees get 24 days of annual leave.'),
    ]);

    expect(isRerankerLoaded()).toBe(true);
    expect(scored[0]?.chunkId).toBe('c2');
    expect(scored[0]?.rerankScore).toBeGreaterThan(0.5);
    expect(scored[1]?.rerankScore).toBeLessThan(0.3);

    const passGate = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: scored,
    });
    expect(passGate.pass).toBe(true);
    if (passGate.pass) {
      expect(passGate.selected).toHaveLength(1);
    }

    const weakOnly = await rerankCandidates('What is the company stock ticker price?', [
      makeCandidate('c3', 'Full-time employees get 24 days of annual leave.'),
    ]);
    const failGate = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: weakOnly,
    });
    expect(failGate.pass).toBe(false);
    if (!failGate.pass) {
      expect(failGate.reason).toBe('weak_evidence');
      expect(failGate.closestPassages).toHaveLength(1);
    }
  });
});
