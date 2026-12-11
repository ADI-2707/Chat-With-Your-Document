import { describe, expect, it } from 'vitest';
import { verifyGeneratedAnswer } from '../src/rag/citations.js';
import type { NumberedSource } from '../src/rag/prompt.js';

const mockSources: NumberedSource[] = [
  {
    marker: 1,
    candidate: {
      chunkId: '00000000-0000-4000-8000-000000000001',
      documentId: '00000000-0000-4000-8000-000000000011',
      documentTitle: 'Leave Policy',
      versionId: '00000000-0000-4000-8000-000000000021',
      versionNo: 2,
      kind: 'table',
      headingPath: 'Leave',
      pageFrom: 6,
      pageTo: 6,
      content: '| Employee type | Annual leave days |\n|---|---|\n| Full-time | 24 |',
      embedText:
        'Document: Leave Policy | Section: Leave | Page 6\n| Employee type | Annual leave days |\n|---|---|\n| Full-time | 24 |',
      tokenCount: 40,
      rrfScore: 0.03,
      rerankScore: 0.92,
    },
  },
];

describe('Server-side citation and numeric verification', () => {
  it('strips unknown markers and keeps valid citations', () => {
    const res = verifyGeneratedAnswer({
      rawText: 'Full-time staff receive 24 days of annual leave [S1][S9].',
      sources: mockSources,
      initialMode: 'answer',
    });

    expect(res.kind).toBe('answer');
    expect(res.content).toBe('Full-time staff receive 24 days of annual leave [S1].');
    expect(res.invalidMarkerCount).toBe(1);
    expect(res.citations).toHaveLength(1);
    expect(res.unverifiedSentences).toHaveLength(0);
  });

  it('downgrades uncited factual answers to not_found', () => {
    const res = verifyGeneratedAnswer({
      rawText: 'Full-time staff receive 24 days of leave. Carryover is 5 days [S99].',
      sources: mockSources,
      initialMode: 'answer',
    });

    expect(res.kind).toBe('not_found');
    expect(res.downgradedUncited).toBe(true);
    expect(res.citations).toHaveLength(0);
  });

  it('normalizes fullwidth lenticular brackets and citation ranges or lists', () => {
    const baseSource = mockSources[0];
    if (!baseSource) {
      throw new Error('Missing mock source');
    }
    const twoSources: NumberedSource[] = [baseSource, { ...baseSource, marker: 2 }];
    const res = verifyGeneratedAnswer({
      rawText: 'Full-time staff receive 24 days of annual leave【S1】 and overview [S1–S2].',
      sources: twoSources,
      initialMode: 'answer',
    });

    expect(res.kind).toBe('answer');
    expect(res.content).toBe(
      'Full-time staff receive 24 days of annual leave[S1] and overview [S1][S2].',
    );
    expect(res.citations).toHaveLength(2);
  });

  it('flags mismatched numbers in sentences against cited sources', () => {
    const res = verifyGeneratedAnswer({
      rawText: 'Full-time staff receive 25 days of annual leave [S1].',
      sources: mockSources,
      initialMode: 'answer',
    });

    expect(res.kind).toBe('answer');
    expect(res.unverifiedSentences).toHaveLength(1);
    expect(res.unverifiedSentences[0]?.unverifiedNumbers).toEqual(['25']);
  });
});
