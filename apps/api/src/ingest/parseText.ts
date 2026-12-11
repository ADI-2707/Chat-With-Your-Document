import type { OutlineRecord } from '../db/schema.js';
import type { Block, ParsedDocument } from './types.js';

function isMarkdownSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) {
    return false;
  }
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const parts = inner.split('|').map((p) => p.trim());
  return parts.length >= 2 && parts.every((p) => /^:?-{2,}:?$/.test(p));
}

function splitPipeRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isAllCapsHeading(line: string): boolean {
  const trimmed = line.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length >= 10) {
    return false;
  }
  return /[A-Z]/.test(trimmed) && !/[a-z]/.test(trimmed);
}

export function parseTextDocument(buffer: Buffer, isMarkdown: boolean): ParsedDocument {
  const decoded = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = decoded.split(/\r?\n/);
  const blocks: Block[] = [];

  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) {
      return;
    }
    const text = paragraphLines.join(' ').replace(/\s+/g, ' ').trim();
    if (text) {
      blocks.push({ type: 'paragraph', text });
    }
    paragraphLines = [];
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      i += 1;
      continue;
    }

    if (isMarkdown) {
      const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        flushParagraph();
        const level = Math.min(3, headingMatch[1]?.length ?? 1) as 1 | 2 | 3;
        const text = (headingMatch[2] ?? '').trim();
        if (text) {
          blocks.push({ type: 'heading', level, text });
        }
        i += 1;
        continue;
      }

      const nextLine = lines[i + 1] ?? '';
      if (trimmed.includes('|') && isMarkdownSeparatorRow(nextLine)) {
        flushParagraph();
        const rows: string[][] = [splitPipeRow(trimmed)];
        i += 2;
        while (i < lines.length) {
          const rowLine = (lines[i] ?? '').trim();
          if (!rowLine || !rowLine.includes('|')) {
            break;
          }
          rows.push(splitPipeRow(rowLine));
          i += 1;
        }
        blocks.push({ type: 'table', rows });
        continue;
      }
    } else if (paragraphLines.length === 0 && isAllCapsHeading(trimmed)) {
      const nextTrimmed = (lines[i + 1] ?? '').trim();
      if (!nextTrimmed) {
        blocks.push({ type: 'heading', level: 2, text: trimmed });
        i += 1;
        continue;
      }
    }

    paragraphLines.push(trimmed);
    i += 1;
  }

  flushParagraph();

  if (blocks.length === 0) {
    throw new Error('INGEST_CODE:EMPTY_DOCUMENT');
  }

  const outline: OutlineRecord[] = [];
  for (const block of blocks) {
    if (block.type === 'heading' && block.level <= 2) {
      outline.push({ level: block.level, text: block.text });
      if (outline.length >= 8) {
        break;
      }
    }
  }

  return {
    blocks,
    pageCount: null,
    warnings: [],
    outline,
  };
}
