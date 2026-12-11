import type { Block } from './types.js';

export interface LineCell {
  text: string;
  x: number;
  endX: number;
}

export interface PdfLine {
  y: number;
  fontSize: number;
  isBold: boolean;
  cells: LineCell[];
  fullText: string;
}

export interface DetectedTableRange {
  startLine: number;
  endLine: number;
  block: Extract<Block, { type: 'table' }>;
}

const ANCHOR_TOLERANCE_PT = 6;
const SNAP_TOLERANCE_PT = 12;
const MIN_TWO_COL_GAP_PT = 48;
const MAX_TWO_COL_CELL_CHARS = 120;
const MAX_TWO_COL_KEY_MEDIAN_CHARS = 60;

export function clusterColumnAnchors(xStarts: number[], tolerance = ANCHOR_TOLERANCE_PT): number[] {
  if (xStarts.length === 0) {
    return [];
  }
  const sorted = [...xStarts].sort((a, b) => a - b);
  const clusters: number[][] = [];

  for (const x of sorted) {
    const last = clusters[clusters.length - 1];
    if (!last) {
      clusters.push([x]);
      continue;
    }
    const avg = last.reduce((sum, v) => sum + v, 0) / last.length;
    if (Math.abs(x - avg) <= tolerance) {
      last.push(x);
    } else {
      clusters.push([x]);
    }
  }

  return clusters.map((group) => {
    const sum = group.reduce((acc, v) => acc + v, 0);
    return Math.round((sum / group.length) * 100) / 100;
  });
}

function findColumnIndex(x: number, anchors: number[]): number {
  let bestIdx = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    if (anchor === undefined) {
      continue;
    }
    const dist = Math.abs(x - anchor);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0 && bestDist <= SNAP_TOLERANCE_PT) {
    return bestIdx;
  }
  return -1;
}

function medianNumber(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function buildRowsFromAnchors(run: PdfLine[], anchors: number[]): string[][] {
  return run.map((row) => {
    const cells = new Array<string>(anchors.length).fill('');
    for (const cell of row.cells) {
      let colIdx = findColumnIndex(cell.x, anchors);
      if (colIdx < 0) {
        let fallbackIdx = 0;
        let fallbackDist = Number.POSITIVE_INFINITY;
        for (let k = 0; k < anchors.length; k++) {
          const d = Math.abs(cell.x - (anchors[k] ?? 0));
          if (d < fallbackDist) {
            fallbackDist = d;
            fallbackIdx = k;
          }
        }
        colIdx = fallbackIdx;
      }
      const current = cells[colIdx] ?? '';
      cells[colIdx] = current ? `${current} ${cell.text.trim()}` : cell.text.trim();
    }
    return cells;
  });
}

function computeSnapRatio(run: PdfLine[], anchors: number[]): number {
  let totalCells = 0;
  let snappedCells = 0;
  for (const row of run) {
    for (const cell of row.cells) {
      totalCells += 1;
      if (findColumnIndex(cell.x, anchors) >= 0) {
        snappedCells += 1;
      }
    }
  }
  return totalCells > 0 ? snappedCells / totalCells : 0;
}

export function detectTablesInLines(lines: PdfLine[], page: number): DetectedTableRange[] {
  const ranges: DetectedTableRange[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    if (!line || line.cells.length < 2) {
      idx += 1;
      continue;
    }

    let end = idx;
    while (end + 1 < lines.length) {
      const next = lines[end + 1];
      if (!next || next.cells.length < 2) {
        break;
      }
      end += 1;
    }

    const run = lines.slice(idx, end + 1);
    const multiCellRunCount = run.filter((r) => r.cells.length >= 3).length;
    const allStarts = run.flatMap((r) => r.cells.map((c) => c.x));
    const anchors = clusterColumnAnchors(allStarts, ANCHOR_TOLERANCE_PT);

    if (run.length >= 3 && multiCellRunCount >= 2 && anchors.length >= 3) {
      const snapRatio = computeSnapRatio(run, anchors);
      if (snapRatio >= 0.7) {
        ranges.push({
          startLine: idx,
          endLine: end,
          block: {
            type: 'table',
            rows: buildRowsFromAnchors(run, anchors),
            page,
            anchors,
          },
        });
        idx = end + 1;
        continue;
      }
    }

    const twoColRunCount = run.filter((r) => r.cells.length === 2).length;
    if (run.length >= 3 && twoColRunCount >= 3 && anchors.length === 2) {
      const gap = (anchors[1] ?? 0) - (anchors[0] ?? 0);
      const snapRatio = computeSnapRatio(run, anchors);
      if (gap >= MIN_TWO_COL_GAP_PT && snapRatio >= 0.85) {
        const rows = buildRowsFromAnchors(run, anchors);
        const withinCellLimit = rows.every((row) =>
          row.every((cell) => cell.length <= MAX_TWO_COL_CELL_CHARS),
        );
        const col0Lengths = rows.map((row) => (row[0] ?? '').length).filter((len) => len > 0);
        const bothPopulatedCount = rows.filter((row) => Boolean(row[0]) && Boolean(row[1])).length;
        if (
          withinCellLimit &&
          bothPopulatedCount >= 2 &&
          medianNumber(col0Lengths) <= MAX_TWO_COL_KEY_MEDIAN_CHARS
        ) {
          ranges.push({
            startLine: idx,
            endLine: end,
            block: {
              type: 'table',
              rows,
              page,
              anchors,
            },
          });
          idx = end + 1;
          continue;
        }
      }
    }

    idx += 1;
  }

  return ranges;
}

function anchorsMatch(a: number[] | undefined, b: number[] | undefined): boolean {
  if (!a || !b || a.length !== b.length || a.length === 0) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const av = a[i];
    const bv = b[i];
    if (av === undefined || bv === undefined || Math.abs(av - bv) > ANCHOR_TOLERANCE_PT) {
      return false;
    }
  }
  return true;
}

function rowsEqual(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return a.every((cell, idx) => cell.trim().toLowerCase() === (b[idx] ?? '').trim().toLowerCase());
}

export function mergeCrossPageTables(blocks: Block[]): Block[] {
  const result: Block[] = [];

  for (const block of blocks) {
    const prev = result[result.length - 1];
    if (
      prev &&
      prev.type === 'table' &&
      block.type === 'table' &&
      prev.page !== undefined &&
      block.page !== undefined &&
      (prev.pageTo ?? prev.page) + 1 === block.page &&
      (prev.rows[0]?.length ?? 0) === (block.rows[0]?.length ?? 0) &&
      anchorsMatch(prev.anchors, block.anchors)
    ) {
      const incomingRows = rowsEqual(prev.rows[0], block.rows[0])
        ? block.rows.slice(1)
        : block.rows;
      prev.rows = [...prev.rows, ...incomingRows];
      prev.pageTo = block.pageTo ?? block.page;
      continue;
    }
    result.push(block);
  }

  return result;
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

export function formatTableMarkdown(rows: string[][]): string {
  if (rows.length === 0) {
    return '';
  }
  const colCount = Math.max(...rows.map((r) => r.length));
  if (colCount === 0) {
    return '';
  }

  const normalizeRow = (row: string[]): string => {
    const padded: string[] = [];
    for (let i = 0; i < colCount; i++) {
      padded.push(escapeMarkdownCell(row[i] ?? ''));
    }
    return `| ${padded.join(' | ')} |`;
  };

  const header = normalizeRow(rows[0] ?? []);
  const separator = `| ${new Array<string>(colCount).fill('---').join(' | ')} |`;
  const body = rows.slice(1).map(normalizeRow);
  return [header, separator, ...body].join('\n');
}
