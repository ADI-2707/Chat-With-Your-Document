import { describe, expect, it } from 'vitest';
import { buildRetrievalQuery, reciprocalRankFusion } from '../src/rag/retrieve.js';

describe('Hybrid retrieval helpers and RRF', () => {
  it('fuses multiple ranked lists using RRF k=60', () => {
    const fused = reciprocalRankFusion([
      ['a', 'b', 'c'],
      ['b', 'd', 'a'],
    ]);

    expect(fused[0]?.id).toBe('b');
    expect(fused[1]?.id).toBe('a');
    expect(fused.map((item) => item.id)).toEqual(['b', 'a', 'd', 'c']);
    expect(fused[0]?.score).toBeCloseTo(1 / 62 + 1 / 61, 8);
  });

  it('expands true follow-up or anaphoric questions without polluting standalone short questions', () => {
    expect(
      buildRetrievalQuery('And for part-timers?', 'What is annual leave for full-time staff?'),
    ).toBe('What is annual leave for full-time staff? And for part-timers?');
    expect(
      buildRetrievalQuery('Does it apply to interns?', 'What is the annual leave policy?'),
    ).toBe('What is the annual leave policy? Does it apply to interns?');
    expect(
      buildRetrievalQuery('How to apply?', 'So what all should I prepare for this exam?'),
    ).toBe('How to apply?');
    expect(
      buildRetrievalQuery(
        'What is the fee in this document?',
        'So what all should I prepare for this exam?',
      ),
    ).toBe('What is the fee in this document?');
    expect(
      buildRetrievalQuery(
        'What are the specific termination notice requirements under clause 7.3(b) in the master services agreement?',
        'How many leave days do interns get?',
      ),
    ).toBe(
      'What are the specific termination notice requirements under clause 7.3(b) in the master services agreement?',
    );
  });
});
