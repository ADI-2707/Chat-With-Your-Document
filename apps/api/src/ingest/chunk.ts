import { AutoTokenizer, type PreTrainedTokenizer } from '@huggingface/transformers';
import { getConfig } from '../config.js';
import type { WarningRecord } from '../db/schema.js';
import { configureTransformersEnv } from './modelsEnv.js';
import { formatTableMarkdown } from './tables.js';
import type { Block } from './types.js';

export interface BuiltChunk {
  ord: number;
  kind: 'text' | 'table';
  headingPath: string;
  pageFrom: number | null;
  pageTo: number | null;
  content: string;
  embedText: string;
  tokenCount: number;
}

const TARGET_CONTENT_TOKENS = 350;
const HARD_MAX_TOTAL_TOKENS = 450;
const MAX_OVERLAP_TOKENS = 60;

let tokenizerPromise: Promise<PreTrainedTokenizer> | null = null;

export function getEmbedTokenizer(): Promise<PreTrainedTokenizer> {
  if (!tokenizerPromise) {
    configureTransformersEnv();
    tokenizerPromise = AutoTokenizer.from_pretrained(getConfig().EMBED_MODEL);
  }
  return tokenizerPromise;
}

export async function countEmbedTokens(text: string): Promise<number> {
  const tokenizer = await getEmbedTokenizer();
  return tokenizer.encode(text).length;
}

export function buildContextHeader(params: {
  documentTitle: string;
  headingPath: string;
  pageFrom: number | null;
  pageTo: number | null;
}): string {
  const section = params.headingPath || 'General';
  let pagePart = '';
  if (params.pageFrom !== null) {
    if (params.pageTo !== null && params.pageTo !== params.pageFrom) {
      pagePart = ` | Page ${params.pageFrom}-${params.pageTo}`;
    } else {
      pagePart = ` | Page ${params.pageFrom}`;
    }
  }
  return `Document: ${params.documentTitle} | Section: ${section}${pagePart}`;
}

function buildEmbedText(header: string, content: string): string {
  return `${header}\n${content}`;
}

function splitSentences(text: string): string[] {
  const raw = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
  return raw.map((s) => s.trim()).filter(Boolean);
}

async function splitLongTextUnit(text: string, maxContentTokens: number): Promise<string[]> {
  if ((await countEmbedTokens(text)) <= maxContentTokens) {
    return [text];
  }

  const sentences = splitSentences(text);
  const pieces: string[] = [];
  let current = '';

  const pushWordSplit = async (longSegment: string) => {
    const words = longSegment.split(/\s+/).filter(Boolean);
    let buf = '';
    for (const word of words) {
      const candidate = buf ? `${buf} ${word}` : word;
      if ((await countEmbedTokens(candidate)) > maxContentTokens) {
        if (buf) {
          pieces.push(buf);
          buf = word;
        } else {
          pieces.push(word.slice(0, 400));
          buf = '';
        }
      } else {
        buf = candidate;
      }
    }
    if (buf) {
      pieces.push(buf);
    }
  };

  for (const sentence of sentences) {
    if ((await countEmbedTokens(sentence)) > maxContentTokens) {
      if (current) {
        pieces.push(current);
        current = '';
      }
      await pushWordSplit(sentence);
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if ((await countEmbedTokens(candidate)) > maxContentTokens) {
      if (current) {
        pieces.push(current);
      }
      current = sentence;
    } else {
      current = candidate;
    }
  }

  if (current) {
    pieces.push(current);
  }
  return pieces;
}

async function getTrailingOverlap(text: string): Promise<string> {
  const sentences = splitSentences(text);
  const last = sentences[sentences.length - 1];
  if (!last) {
    return '';
  }
  if ((await countEmbedTokens(last)) <= MAX_OVERLAP_TOKENS) {
    return last;
  }
  return '';
}

function truncateRowCells(row: string[], maxLen = 200): string[] {
  return row.map((cell) => (cell.length > maxLen ? `${cell.slice(0, maxLen - 1)}…` : cell));
}

export async function chunkBlocks(params: {
  documentTitle: string;
  blocks: Block[];
}): Promise<{ chunks: BuiltChunk[]; warnings: WarningRecord[] }> {
  const headingStack: string[] = [];
  const chunks: BuiltChunk[] = [];
  const warnings: WarningRecord[] = [];
  let tableTruncated = false;

  interface TextBufferItem {
    text: string;
    page: number | null;
  }
  let textBuffer: TextBufferItem[] = [];
  let bufferHeadingPath = '';
  let previousSectionChunkText = '';
  let previousSectionHeading = '';

  const currentHeadingPath = () => headingStack.filter(Boolean).join(' › ');

  const flushTextBuffer = async (resetOverlap: boolean) => {
    if (textBuffer.length === 0) {
      if (resetOverlap) {
        previousSectionChunkText = '';
      }
      return;
    }

    const headingPath = bufferHeadingPath;
    const rawPages = textBuffer.map((b) => b.page).filter((p): p is number => p !== null);
    const pageFrom = rawPages.length > 0 ? Math.min(...rawPages) : null;
    const pageTo = rawPages.length > 0 ? Math.max(...rawPages) : null;

    const header = buildContextHeader({
      documentTitle: params.documentTitle,
      headingPath,
      pageFrom,
      pageTo,
    });
    const headerTokens = await countEmbedTokens(`${header}\n`);
    const maxContentTokens = Math.max(80, HARD_MAX_TOTAL_TOKENS - headerTokens);
    const targetTokens = Math.min(TARGET_CONTENT_TOKENS, maxContentTokens);

    const paragraphs: string[] = [];
    if (previousSectionChunkText && previousSectionHeading === headingPath) {
      const overlap = await getTrailingOverlap(previousSectionChunkText);
      if (overlap) {
        paragraphs.push(overlap);
      }
    }
    for (const item of textBuffer) {
      const splitUnits = await splitLongTextUnit(item.text, maxContentTokens);
      paragraphs.push(...splitUnits);
    }

    let currentParts: string[] = [];
    const emitTextChunk = async (parts: string[]) => {
      const content = parts.join('\n\n').trim();
      if (!content) {
        return;
      }
      const embedText = buildEmbedText(header, content);
      const tokenCount = await countEmbedTokens(embedText);
      chunks.push({
        ord: chunks.length,
        kind: 'text',
        headingPath,
        pageFrom,
        pageTo,
        content,
        embedText,
        tokenCount,
      });
      previousSectionChunkText = content;
      previousSectionHeading = headingPath;
    };

    for (const part of paragraphs) {
      const candidate = [...currentParts, part].join('\n\n');
      const candidateTokens = await countEmbedTokens(candidate);
      if (currentParts.length > 0 && candidateTokens > targetTokens) {
        await emitTextChunk(currentParts);
        const overlap = await getTrailingOverlap(currentParts.join('\n\n'));
        if (overlap && (await countEmbedTokens(`${overlap}\n\n${part}`)) <= maxContentTokens) {
          currentParts = [overlap, part];
        } else {
          currentParts = [part];
        }
      } else {
        currentParts.push(part);
      }
    }

    if (currentParts.length > 0) {
      await emitTextChunk(currentParts);
    }

    textBuffer = [];
    if (resetOverlap) {
      previousSectionChunkText = '';
      previousSectionHeading = '';
    }
  };

  for (const block of params.blocks) {
    if (block.type === 'heading') {
      if (block.level <= 2) {
        await flushTextBuffer(true);
      } else {
        await flushTextBuffer(false);
      }
      headingStack.length = block.level - 1;
      headingStack[block.level - 1] = block.text.trim();
      bufferHeadingPath = currentHeadingPath();
      continue;
    }

    if (block.type === 'paragraph') {
      if (textBuffer.length === 0) {
        bufferHeadingPath = currentHeadingPath();
      }
      textBuffer.push({
        text: block.text,
        page: block.page ?? null,
      });
      continue;
    }

    if (block.type === 'table') {
      await flushTextBuffer(false);
      const headingPath = currentHeadingPath();
      const pageFrom = block.page ?? null;
      const pageTo = block.pageTo ?? block.page ?? null;
      const header = buildContextHeader({
        documentTitle: params.documentTitle,
        headingPath,
        pageFrom,
        pageTo,
      });

      const headerRow = block.rows[0] ?? [];
      const dataRows = block.rows.slice(1);
      const fullMd = formatTableMarkdown(block.rows);
      const fullEmbed = buildEmbedText(header, fullMd);

      if ((await countEmbedTokens(fullEmbed)) <= HARD_MAX_TOTAL_TOKENS) {
        const tokenCount = await countEmbedTokens(fullEmbed);
        chunks.push({
          ord: chunks.length,
          kind: 'table',
          headingPath,
          pageFrom,
          pageTo,
          content: fullMd,
          embedText: fullEmbed,
          tokenCount,
        });
        continue;
      }

      if (dataRows.length === 0) {
        const truncated = truncateRowCells(headerRow);
        tableTruncated = true;
        const content = formatTableMarkdown([truncated]);
        const embedText = buildEmbedText(header, content);
        chunks.push({
          ord: chunks.length,
          kind: 'table',
          headingPath,
          pageFrom,
          pageTo,
          content,
          embedText,
          tokenCount: await countEmbedTokens(embedText),
        });
        continue;
      }

      let currentRows: string[][] = [headerRow];
      for (const rawRow of dataRows) {
        let row = rawRow;
        const singleRowEmbed = buildEmbedText(header, formatTableMarkdown([headerRow, row]));
        if ((await countEmbedTokens(singleRowEmbed)) > HARD_MAX_TOTAL_TOKENS) {
          row = truncateRowCells(row, 200);
          tableTruncated = true;
        }

        const candidateRows = [...currentRows, row];
        const candidateEmbed = buildEmbedText(header, formatTableMarkdown(candidateRows));
        if (
          currentRows.length > 1 &&
          (await countEmbedTokens(candidateEmbed)) > HARD_MAX_TOTAL_TOKENS
        ) {
          const content = formatTableMarkdown(currentRows);
          const embedText = buildEmbedText(header, content);
          chunks.push({
            ord: chunks.length,
            kind: 'table',
            headingPath,
            pageFrom,
            pageTo,
            content,
            embedText,
            tokenCount: await countEmbedTokens(embedText),
          });
          currentRows = [headerRow, row];
        } else {
          currentRows.push(row);
        }
      }

      if (currentRows.length > 1) {
        const content = formatTableMarkdown(currentRows);
        const embedText = buildEmbedText(header, content);
        chunks.push({
          ord: chunks.length,
          kind: 'table',
          headingPath,
          pageFrom,
          pageTo,
          content,
          embedText,
          tokenCount: await countEmbedTokens(embedText),
        });
      }
    }
  }

  await flushTextBuffer(true);

  if (tableTruncated) {
    warnings.push({
      code: 'TABLE_ROW_TRUNCATED',
      message: 'One or more oversized table cells were truncated to fit token limits.',
    });
  }

  return { chunks, warnings };
}
