import { describe, expect, it } from 'vitest';
import { chunkBlocks, countEmbedTokens } from '../src/ingest/chunk.js';
import type { Block } from '../src/ingest/types.js';

describe('Token-aware chunking', () => {
  it('keeps all chunks under 450 tokens, starts new chunks on headings, and adds context headers', async () => {
    const longPara = Array.from(
      { length: 80 },
      (_, i) => `Sentence number ${i + 1} defines policy term ${i * 10}.`,
    ).join(' ');

    const blocks: Block[] = [
      { type: 'heading', level: 1, text: 'Benefits', page: 1 },
      { type: 'heading', level: 2, text: 'Leave', page: 1 },
      { type: 'paragraph', text: longPara, page: 1 },
      { type: 'heading', level: 2, text: 'Travel', page: 2 },
      { type: 'paragraph', text: 'Economy airfare is reimbursed for business trips.', page: 2 },
    ];

    const { chunks } = await chunkBlocks({
      documentTitle: 'Employee Handbook',
      blocks,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const chunk of chunks) {
      expect(chunk.tokenCount).toBeLessThanOrEqual(450);
      expect(await countEmbedTokens(chunk.embedText)).toBe(chunk.tokenCount);
      expect(chunk.embedText.startsWith('Document: Employee Handbook | Section:')).toBe(true);
    }

    const travelChunk = chunks.find((c) => c.content.includes('Economy airfare'));
    expect(travelChunk).toBeDefined();
    expect(travelChunk?.headingPath).toBe('Benefits › Travel');
    expect(travelChunk?.content).not.toContain('Sentence number 40');
  });

  it('splits oversized tables by rows while repeating the markdown header row', async () => {
    const header = ['Employee ID', 'Department', 'Annual Allocation', 'Notes'];
    const rows: string[][] = [header];
    for (let i = 1; i <= 35; i++) {
      rows.push([
        `EMP-${1000 + i}`,
        `Engineering Division ${i}`,
        `${20 + (i % 5)} days`,
        `Standard annual entitlement tier ${i}`,
      ]);
    }

    const blocks: Block[] = [
      { type: 'heading', level: 1, text: 'Schedules', page: 4 },
      { type: 'table', rows, page: 4, pageTo: 5 },
    ];

    const { chunks } = await chunkBlocks({
      documentTitle: 'HR Appendix',
      blocks,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const chunk of chunks) {
      expect(chunk.kind).toBe('table');
      expect(chunk.tokenCount).toBeLessThanOrEqual(450);
      expect(chunk.content).toContain('| Employee ID | Department | Annual Allocation | Notes |');
      expect(chunk.pageFrom).toBe(4);
      expect(chunk.pageTo).toBe(5);
    }
  });
});
