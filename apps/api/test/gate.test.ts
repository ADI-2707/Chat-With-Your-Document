import { describe, expect, it } from 'vitest';
import { evaluateEvidenceGate } from '../src/rag/gate.js';
import type { RerankedCandidate } from '../src/rag/rerank.js';

function makeCandidate(
  ord: number,
  rerankScore: number,
  documentId = '11111111-1111-4111-8111-111111111111',
): RerankedCandidate {
  return {
    chunkId: `00000000-0000-4000-8000-${String(ord).padStart(12, '0')}`,
    documentId,
    documentTitle: 'Notification',
    versionId: '22222222-2222-4222-8222-222222222222',
    versionNo: 1,
    kind: 'text',
    headingPath: 'How to Apply',
    pageFrom: ord,
    pageTo: ord,
    content: `Passage ${ord}`,
    embedText: `Document: Notification | Section: How to Apply | Page ${ord}\nPassage ${ord}`,
    tokenCount: 20,
    rrfScore: 0.03,
    rerankScore,
  };
}

describe('Evidence gate selection and refusal', () => {
  it('refuses before LLM when best score falls below minScore', () => {
    const decision = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: [makeCandidate(1, 0.14), makeCandidate(2, 0.08)],
      minScoreOverride: 0.15,
    });

    expect(decision.pass).toBe(false);
    if (!decision.pass) {
      expect(decision.reason).toBe('weak_evidence');
      expect(decision.closestPassages).toHaveLength(2);
    }
  });

  it('retains secondary supporting chunks above minScore instead of dropping 0.395 under 0.791', () => {
    const decision = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: [
        makeCandidate(1, 0.791),
        makeCandidate(2, 0.395),
        makeCandidate(3, 0.344),
        makeCandidate(4, 0.09),
      ],
      minScoreOverride: 0.15,
    });

    expect(decision.pass).toBe(true);
    if (decision.pass) {
      expect(decision.selected.map((c) => c.pageFrom)).toEqual([1, 2, 3]);
    }
  });

  it('keeps at least top 3 above-floor chunks even when bestScore is near 1.0', () => {
    const decision = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: [
        makeCandidate(1, 0.998),
        makeCandidate(2, 0.3),
        makeCandidate(3, 0.2),
        makeCandidate(4, 0.16),
      ],
      minScoreOverride: 0.15,
    });

    expect(decision.pass).toBe(true);
    if (decision.pass) {
      expect(decision.selected.map((c) => c.pageFrom)).toEqual([1, 2, 3]);
    }
  });

  it('excludes weak chunks from unrelated documents when top match is strong', () => {
    const docA = '11111111-1111-4111-8111-111111111111';
    const docB = '33333333-3333-4333-8333-333333333333';
    const decision = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: [
        makeCandidate(1, 0.95, docA),
        makeCandidate(2, 0.22, docB),
        makeCandidate(3, 0.18, docB),
      ],
      minScoreOverride: 0.15,
    });

    expect(decision.pass).toBe(true);
    if (decision.pass) {
      expect(decision.selected.map((c) => c.pageFrom)).toEqual([1]);
    }
  });

  it('retains strong chunks from other documents for cross-document questions', () => {
    const docA = '11111111-1111-4111-8111-111111111111';
    const docB = '33333333-3333-4333-8333-333333333333';
    const decision = evaluateEvidenceGate({
      hasReadyDocuments: true,
      scoredCandidates: [
        makeCandidate(1, 0.9, docA),
        makeCandidate(2, 0.65, docB),
        makeCandidate(3, 0.18, docB),
      ],
      minScoreOverride: 0.15,
    });

    expect(decision.pass).toBe(true);
    if (decision.pass) {
      expect(decision.selected.map((c) => c.pageFrom)).toEqual([1, 2]);
    }
  });
});
