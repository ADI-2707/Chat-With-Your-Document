import mammoth from 'mammoth';
import type { OutlineRecord } from '../db/schema.js';
import { logger } from '../log.js';
import type { Block, ParsedDocument } from './types.js';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => String.fromCharCode(Number(dec)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTableHtml(tableHtml: string): string[][] {
  const rows: string[][] = [];
  const trMatches = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  for (const tr of trMatches) {
    const cells: string[] = [];
    const cellMatches = tr.match(/<(?:td|th)\b[^>]*>[\s\S]*?<\/(?:td|th)>/gi) ?? [];
    for (const cell of cellMatches) {
      cells.push(stripTags(cell));
    }
    if (cells.length > 0) {
      rows.push(cells);
    }
  }
  return rows;
}

export async function parseDocx(buffer: Buffer): Promise<ParsedDocument> {
  const result = await mammoth.convertToHtml({ buffer });
  if (result.messages.length > 0) {
    logger.debug({ warningCount: result.messages.length }, 'DOCX parser warnings');
  }

  const html = result.value;
  const blocks: Block[] = [];
  const blockPattern = /<(h[1-3]|p|li|table)\b[^>]*>[\s\S]*?<\/\1>/gi;

  let match: RegExpExecArray | null = blockPattern.exec(html);
  while (match !== null) {
    const tag = (match[1] ?? '').toLowerCase();
    const raw = match[0];

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const level = Number(tag[1]) as 1 | 2 | 3;
      const text = stripTags(raw);
      if (text) {
        blocks.push({ type: 'heading', level, text });
      }
    } else if (tag === 'p') {
      const text = stripTags(raw);
      if (text) {
        blocks.push({ type: 'paragraph', text });
      }
    } else if (tag === 'li') {
      const text = stripTags(raw);
      if (text) {
        blocks.push({ type: 'paragraph', text: `• ${text}` });
      }
    } else if (tag === 'table') {
      const rows = parseTableHtml(raw);
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
    }

    match = blockPattern.exec(html);
  }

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
