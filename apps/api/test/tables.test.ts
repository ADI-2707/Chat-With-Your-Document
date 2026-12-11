import { describe, expect, it } from 'vitest';
import {
  clusterColumnAnchors,
  detectTablesInLines,
  formatTableMarkdown,
  mergeCrossPageTables,
  type PdfLine,
} from '../src/ingest/tables.js';
import type { Block } from '../src/ingest/types.js';

function makeLine(y: number, cells: Array<[number, string]>): PdfLine {
  return {
    y,
    fontSize: 10,
    isBold: false,
    cells: cells.map(([x, text]) => ({ x, text, endX: x + text.length * 5 })),
    fullText: cells.map(([, t]) => t).join(' '),
  };
}

describe('Table reconstruction', () => {
  it('clusters nearby x-positions into column anchors within 6pt', () => {
    const anchors = clusterColumnAnchors([54, 56, 190, 193, 320, 322, 440, 441]);
    expect(anchors).toEqual([55, 191.5, 321, 440.5]);
  });

  it('preserves empty cells without shifting values left', () => {
    const lines: PdfLine[] = [
      makeLine(640, [
        [54, 'Role'],
        [190, 'Days'],
        [320, 'Carryover'],
        [440, 'Eligibility'],
      ]),
      makeLine(616, [
        [54, 'Full-time'],
        [190, '24'],
        [320, '5 days'],
        [440, 'Day 1'],
      ]),
      makeLine(594, [
        [54, 'Intern'],
        [190, '6'],
        [440, 'After 90 days'],
      ]),
    ];

    const detected = detectTablesInLines(lines, 6);
    expect(detected).toHaveLength(1);
    expect(detected[0]?.block.rows).toEqual([
      ['Role', 'Days', 'Carryover', 'Eligibility'],
      ['Full-time', '24', '5 days', 'Day 1'],
      ['Intern', '6', '', 'After 90 days'],
    ]);
  });

  it('merges tables across consecutive pages and deduplicates repeated header', () => {
    const t1: Block = {
      type: 'table',
      page: 6,
      anchors: [54, 190, 320],
      rows: [
        ['Type', 'Days', 'Cap'],
        ['Full-time', '20', '5'],
      ],
    };
    const t2: Block = {
      type: 'table',
      page: 7,
      anchors: [55, 191, 319],
      rows: [
        ['Type', 'Days', 'Cap'],
        ['Contract', '0', '0'],
      ],
    };

    const merged = mergeCrossPageTables([t1, t2]);
    expect(merged).toHaveLength(1);
    const table = merged[0];
    expect(table?.type).toBe('table');
    if (table?.type === 'table') {
      expect(table.page).toBe(6);
      expect(table.pageTo).toBe(7);
      expect(table.rows).toEqual([
        ['Type', 'Days', 'Cap'],
        ['Full-time', '20', '5'],
        ['Contract', '0', '0'],
      ]);
      expect(formatTableMarkdown(table.rows)).toContain('| Contract | 0 | 0 |');
    }
  });

  it('detects aligned two-column tables while ignoring misaligned or prose lines', () => {
    const twoColLines: PdfLine[] = [
      makeLine(680, [
        [54, 'Item'],
        [200, 'Details'],
      ]),
      makeLine(656, [
        [54, 'Deadline'],
        [200, '48 hours from receiving brief'],
      ]),
      makeLine(632, [
        [54, 'Stack'],
        [200, 'TypeScript, Next.js, Express'],
      ]),
    ];

    const detected = detectTablesInLines(twoColLines, 1);
    expect(detected).toHaveLength(1);
    expect(detected[0]?.block.rows).toEqual([
      ['Item', 'Details'],
      ['Deadline', '48 hours from receiving brief'],
      ['Stack', 'TypeScript, Next.js, Express'],
    ]);

    const misalignedLines: PdfLine[] = [
      makeLine(680, [
        [54, 'Left column sentence'],
        [180, 'Right column text'],
      ]),
      makeLine(656, [
        [82, 'Shifted start'],
        [260, 'Far shifted text'],
      ]),
      makeLine(632, [
        [54, 'Another line'],
        [210, 'Different anchor'],
      ]),
    ];

    expect(detectTablesInLines(misalignedLines, 1)).toEqual([]);
  });
});
