import { MAX_PDF_PAGES } from '@lens/shared';
import { getDocumentProxy } from 'unpdf';
import type { OutlineRecord, WarningRecord } from '../db/schema.js';
import {
  detectTablesInLines,
  mergeCrossPageTables,
  type LineCell,
  type PdfLine,
} from './tables.js';
import type { Block, ParsedDocument } from './types.js';

interface RawItem {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  isBold: boolean;
}

interface PageLines {
  page: number;
  height: number;
  lines: PdfLine[];
  charCount: number;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 10;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 10;
}

function normalizeHeaderFooter(text: string): string {
  return text.replace(/\d/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
}

function groupItemsIntoLines(items: RawItem[]): PdfLine[] {
  if (items.length === 0) {
    return [];
  }
  const medFont = median(items.map((i) => i.fontSize).filter((s) => s > 0));
  const yThreshold = 0.5 * medFont;

  const sorted = [...items].sort((a, b) => {
    if (Math.abs(a.y - b.y) > yThreshold) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const groups: RawItem[][] = [];
  for (const item of sorted) {
    const lastGroup = groups[groups.length - 1];
    const anchor = lastGroup?.[0];
    if (!lastGroup || !anchor || Math.abs(item.y - anchor.y) > yThreshold) {
      groups.push([item]);
    } else {
      lastGroup.push(item);
    }
  }

  const lines: PdfLine[] = [];
  for (const group of groups) {
    group.sort((a, b) => a.x - b.x);
    const lineFont = median(group.map((g) => g.fontSize).filter((s) => s > 0));
    const spaceGap = 0.25 * lineFont;
    const cellGap = 1.5 * lineFont;

    const cells: LineCell[] = [];
    let boldChars = 0;
    let totalChars = 0;

    for (const item of group) {
      const trimmed = item.str;
      if (!trimmed.trim()) {
        continue;
      }
      const len = trimmed.trim().length;
      totalChars += len;
      if (item.isBold) {
        boldChars += len;
      }

      const itemEndX = item.x + Math.max(item.width, len * lineFont * 0.45);
      const prevCell = cells[cells.length - 1];

      if (!prevCell) {
        cells.push({ text: trimmed.trim(), x: item.x, endX: itemEndX });
        continue;
      }

      const gap = item.x - prevCell.endX;
      if (gap > cellGap) {
        cells.push({ text: trimmed.trim(), x: item.x, endX: itemEndX });
      } else if (gap > spaceGap) {
        prevCell.text = `${prevCell.text} ${trimmed.trim()}`;
        prevCell.endX = Math.max(prevCell.endX, itemEndX);
      } else {
        prevCell.text = `${prevCell.text}${trimmed.trim()}`;
        prevCell.endX = Math.max(prevCell.endX, itemEndX);
      }
    }

    if (cells.length === 0) {
      continue;
    }

    lines.push({
      y: group[0]?.y ?? 0,
      fontSize: lineFont,
      isBold: totalChars > 0 && boldChars / totalChars >= 0.6,
      cells,
      fullText: cells
        .map((c) => c.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    });
  }

  return lines;
}

function joinParagraphLines(lines: PdfLine[]): string {
  let result = '';
  for (const line of lines) {
    const text = line.fullText.trim();
    if (!text) {
      continue;
    }
    if (!result) {
      result = text;
      continue;
    }
    if (result.endsWith('-') && /^[a-z]/.test(text)) {
      result = `${result.slice(0, -1)}${text}`;
    } else {
      result = `${result} ${text}`;
    }
  }
  return result.trim();
}

function classifyError(err: unknown): never {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
    throw new Error('INGEST_CODE:PDF_ENCRYPTED');
  }
  throw new Error('INGEST_CODE:PDF_CORRUPT');
}

export async function parsePdf(buffer: Buffer): Promise<ParsedDocument> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer));
  } catch (err) {
    classifyError(err);
  }

  try {
    const pageCount = pdf.numPages;
    if (pageCount > MAX_PDF_PAGES) {
      throw new Error('INGEST_CODE:TOO_MANY_PAGES');
    }

    const pages: PageLines[] = [];
    const noTextPages: number[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const styles = (textContent.styles ?? {}) as Record<string, { fontFamily?: string }>;

      const rawItems: RawItem[] = [];
      let charCount = 0;

      for (const entry of textContent.items) {
        if (!('str' in entry) || typeof entry.str !== 'string') {
          continue;
        }
        const trimmedCount = entry.str.replace(/\s+/g, '').length;
        charCount += trimmedCount;
        if (trimmedCount === 0) {
          continue;
        }
        const t = entry.transform as number[];
        const x = t[4] ?? 0;
        const y = t[5] ?? 0;
        const fontSize = Math.hypot(t[2] ?? 0, t[3] ?? 0) || entry.height || 10;
        const fontName = typeof entry.fontName === 'string' ? entry.fontName : '';
        const fontFamily = styles[fontName]?.fontFamily ?? '';
        const isBold =
          fontName.toLowerCase().includes('bold') || fontFamily.toLowerCase().includes('bold');

        rawItems.push({
          str: entry.str,
          x,
          y,
          width: typeof entry.width === 'number' ? entry.width : 0,
          fontSize,
          isBold,
        });
      }

      if (viewport.width > 0 && viewport.height > 0 && charCount < 20) {
        noTextPages.push(pageNum);
      }

      pages.push({
        page: pageNum,
        height: viewport.height || 792,
        lines: groupItemsIntoLines(rawItems),
        charCount,
      });
    }

    if (pageCount > 0 && noTextPages.length === pageCount) {
      throw new Error('INGEST_CODE:SCANNED_PDF');
    }

    const warnings: WarningRecord[] = [];
    if (noTextPages.length > 0) {
      warnings.push({
        code: 'NO_TEXT_LAYER',
        pages: noTextPages,
        message: 'Some pages contain no readable text layer.',
      });
    }

    const hfPageSets = new Map<string, Set<number>>();
    for (const pg of pages) {
      const topCut = pg.height * 0.92;
      const bottomCut = pg.height * 0.08;
      for (const line of pg.lines) {
        if (line.y >= topCut || line.y <= bottomCut) {
          const norm = normalizeHeaderFooter(line.fullText);
          if (norm) {
            const set = hfPageSets.get(norm) ?? new Set<number>();
            set.add(pg.page);
            hfPageSets.set(norm, set);
          }
        }
      }
    }

    const minPagesForHf = pageCount >= 2 ? Math.max(2, Math.ceil(pageCount * 0.5)) : 2;
    const repeatedHf = new Set<string>();
    for (const [norm, set] of hfPageSets.entries()) {
      if (set.size >= minPagesForHf) {
        repeatedHf.add(norm);
      }
    }

    for (const pg of pages) {
      const topCut = pg.height * 0.92;
      const bottomCut = pg.height * 0.08;
      pg.lines = pg.lines.filter((line) => {
        if (line.y >= topCut || line.y <= bottomCut) {
          const norm = normalizeHeaderFooter(line.fullText);
          return !repeatedHf.has(norm);
        }
        return true;
      });
    }

    const allFontSizes = pages.flatMap((p) => p.lines.map((l) => l.fontSize));
    const bodyMedianSize = median(allFontSizes);

    const headingSizes: number[] = [];
    for (const pg of pages) {
      for (const line of pg.lines) {
        const words = line.fullText.split(/\s+/).filter(Boolean).length;
        const isLarge = line.fontSize >= bodyMedianSize * 1.25;
        const isShortBold = line.isBold && words > 0 && words < 12 && !line.fullText.endsWith('.');
        if (isLarge || isShortBold) {
          headingSizes.push(Math.round(line.fontSize * 10) / 10);
        }
      }
    }
    const distinctHeadingSizes = [...new Set(headingSizes)].sort((a, b) => b - a);

    const rawBlocks: Block[] = [];

    for (const pg of pages) {
      const tableRanges = detectTablesInLines(pg.lines, pg.page);
      const rangeByStart = new Map<number, (typeof tableRanges)[number]>();
      for (const tr of tableRanges) {
        rangeByStart.set(tr.startLine, tr);
      }

      let i = 0;
      let paragraphBuf: PdfLine[] = [];

      const flushParagraph = () => {
        if (paragraphBuf.length === 0) {
          return;
        }
        const text = joinParagraphLines(paragraphBuf);
        if (text) {
          rawBlocks.push({ type: 'paragraph', text, page: pg.page });
        }
        paragraphBuf = [];
      };

      while (i < pg.lines.length) {
        const tableMatch = rangeByStart.get(i);
        if (tableMatch) {
          flushParagraph();
          rawBlocks.push(tableMatch.block);
          i = tableMatch.endLine + 1;
          continue;
        }

        const line = pg.lines[i];
        if (!line) {
          i += 1;
          continue;
        }

        const words = line.fullText.split(/\s+/).filter(Boolean).length;
        const isLarge = line.fontSize >= bodyMedianSize * 1.25;
        const isShortBold = line.isBold && words > 0 && words < 12 && !line.fullText.endsWith('.');

        if (isLarge || isShortBold) {
          flushParagraph();
          const roundedSize = Math.round(line.fontSize * 10) / 10;
          const sizeRank = distinctHeadingSizes.indexOf(roundedSize);
          const level = (sizeRank >= 0 ? Math.min(3, sizeRank + 1) : 2) as 1 | 2 | 3;
          rawBlocks.push({
            type: 'heading',
            level,
            text: line.fullText,
            page: pg.page,
          });
          i += 1;
          continue;
        }

        const prevLine = paragraphBuf[paragraphBuf.length - 1];
        if (prevLine) {
          const lineHeight = Math.max(prevLine.fontSize, line.fontSize, 10) * 1.2;
          if (prevLine.y - line.y > 1.5 * lineHeight) {
            flushParagraph();
          }
        }
        paragraphBuf.push(line);
        i += 1;
      }

      flushParagraph();
    }

    const blocks = mergeCrossPageTables(rawBlocks);
    if (blocks.length === 0) {
      throw new Error('INGEST_CODE:EMPTY_DOCUMENT');
    }

    const outline: OutlineRecord[] = [];
    for (const block of blocks) {
      if (block.type === 'heading' && block.level <= 2) {
        outline.push({
          level: block.level,
          text: block.text,
          page: block.page,
        });
        if (outline.length >= 8) {
          break;
        }
      }
    }

    return {
      blocks,
      pageCount,
      warnings,
      outline,
    };
  } finally {
    const disposable = pdf as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    if (typeof disposable.destroy === 'function') {
      await disposable.destroy();
    } else if (typeof disposable.cleanup === 'function') {
      await disposable.cleanup();
    }
  }
}
