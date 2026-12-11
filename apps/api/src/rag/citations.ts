import type { UnverifiedSentence } from '@lens/shared';
import type { NumberedSource } from './prompt.js';

export interface VerifiedCitationRecord {
  marker: number;
  documentId: string;
  versionId: string;
  chunkId: string;
  documentTitle: string;
  versionNo: number;
  pageFrom: number | null;
  pageTo: number | null;
  snippet: string;
}

export interface CitationVerificationResult {
  kind: 'answer' | 'not_found' | 'fallback_passages';
  content: string;
  citations: VerifiedCitationRecord[];
  unverifiedSentences: UnverifiedSentence[];
  invalidMarkerCount: number;
  downgradedUncited: boolean;
}

function normalizeForNumberSearch(text: string): string {
  return text.replace(/[,\s]+/g, '');
}

function normalizeToken(token: string): string {
  return token.replace(/[,\s]+/g, '').replace(/[.:;,]+$/, '');
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractSnippet(content: string): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  return clean.slice(0, 400);
}

function normalizeCitationSyntax(text: string): string {
  const asciiBrackets = text.replace(/【/g, '[').replace(/】/g, ']');
  const expandedRanges = asciiBrackets.replace(
    /\[S(\d+)\s*[–—-]\s*S(\d+)\]/gi,
    (_full, startStr: string, endStr: string) => {
      const start = Number(startStr);
      const end = Number(endStr);
      if (!Number.isInteger(start) || !Number.isInteger(end) || end < start || end - start > 10) {
        return `[S${startStr}][S${endStr}]`;
      }
      const tags: string[] = [];
      for (let i = start; i <= end; i++) {
        tags.push(`[S${i}]`);
      }
      return tags.join('');
    },
  );
  return expandedRanges.replace(/\[(S\d+(?:\s*,\s*S\d+)+)\]/gi, (_full, inner: string) =>
    inner
      .split(',')
      .map((part) => `[${part.trim().toUpperCase()}]`)
      .join(''),
  );
}

export function verifyGeneratedAnswer(params: {
  rawText: string;
  sources: NumberedSource[];
  initialMode: 'answer' | 'fallback_passages';
}): CitationVerificationResult {
  const trimmed = normalizeCitationSyntax(params.rawText.trim());
  if (!trimmed || trimmed === 'NOT_FOUND' || /^NOT_FOUND\b/.test(trimmed)) {
    return {
      kind: 'not_found',
      content: "I couldn't find this in your documents.",
      citations: [],
      unverifiedSentences: [],
      invalidMarkerCount: 0,
      downgradedUncited: false,
    };
  }

  const sourceByMarker = new Map<number, NumberedSource>();
  for (const src of params.sources) {
    sourceByMarker.set(src.marker, src);
  }

  let invalidMarkerCount = 0;
  const usedMarkers = new Set<number>();

  const cleaned = trimmed
    .replace(/\[S(\d+)\]/g, (full, numStr: string) => {
      const marker = Number(numStr);
      if (!sourceByMarker.has(marker)) {
        invalidMarkerCount += 1;
        return '';
      }
      usedMarkers.add(marker);
      return full;
    })
    .replace(/\s+([.,;!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (usedMarkers.size === 0) {
    return {
      kind: 'not_found',
      content: "I couldn't find this in your documents.",
      citations: [],
      unverifiedSentences: [],
      invalidMarkerCount,
      downgradedUncited: true,
    };
  }

  const orderedMarkers = [...usedMarkers].sort((a, b) => a - b);
  const citations: VerifiedCitationRecord[] = [];
  for (const marker of orderedMarkers) {
    const src = sourceByMarker.get(marker);
    if (!src) {
      continue;
    }
    citations.push({
      marker,
      documentId: src.candidate.documentId,
      versionId: src.candidate.versionId,
      chunkId: src.candidate.chunkId,
      documentTitle: src.candidate.documentTitle,
      versionNo: src.candidate.versionNo,
      pageFrom: src.candidate.pageFrom,
      pageTo: src.candidate.pageTo,
      snippet: extractSnippet(src.candidate.content),
    });
  }

  const sentences = splitSentences(cleaned);
  const unverifiedSentences: UnverifiedSentence[] = [];

  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i] ?? '';
    const sentenceMarkers: number[] = [];
    sentence.replace(/\[S(\d+)\]/g, (_m, n: string) => {
      const val = Number(n);
      if (sourceByMarker.has(val)) {
        sentenceMarkers.push(val);
      }
      return '';
    });

    const withoutMarkers = sentence.replace(/\[S\d+\]/g, ' ');
    const numberMatches = withoutMarkers.match(/\d[\d,.:/%-]*/g) ?? [];
    if (numberMatches.length === 0) {
      continue;
    }

    const citedTextNorm = sentenceMarkers
      .map((m) => {
        const src = sourceByMarker.get(m);
        if (!src) {
          return '';
        }
        return normalizeForNumberSearch(`${src.candidate.embedText} ${src.candidate.content}`);
      })
      .join(' ');

    const unverifiedNumbers: string[] = [];
    for (const rawNum of numberMatches) {
      const norm = normalizeToken(rawNum);
      if (!norm) {
        continue;
      }
      if (!citedTextNorm.includes(norm)) {
        unverifiedNumbers.push(rawNum);
      }
    }

    if (unverifiedNumbers.length > 0) {
      unverifiedSentences.push({
        sentenceIndex: i,
        text: sentence,
        unverifiedNumbers,
      });
    }
  }

  return {
    kind: params.initialMode,
    content: cleaned,
    citations,
    unverifiedSentences,
    invalidMarkerCount,
    downgradedUncited: false,
  };
}
