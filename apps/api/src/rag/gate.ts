import type { SseClosestPassage } from '@lens/shared';
import { getConfig } from '../config.js';
import type { RerankedCandidate } from './rerank.js';

export type GateDecision =
  | {
      pass: true;
      bestScore: number;
      selected: RerankedCandidate[];
      closestPassages: SseClosestPassage[];
    }
  | {
      pass: false;
      reason: 'no_documents' | 'no_match' | 'weak_evidence';
      bestScore: number;
      closestPassages: SseClosestPassage[];
    };

export function toClosestPassages(candidates: RerankedCandidate[], count = 3): SseClosestPassage[] {
  return candidates.slice(0, count).map((c) => ({
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    versionId: c.versionId,
    versionNo: c.versionNo,
    pageFrom: c.pageFrom,
    pageTo: c.pageTo,
    snippet: c.content.slice(0, 400),
    score: Math.round(c.rerankScore * 1000) / 1000,
  }));
}

export function evaluateEvidenceGate(params: {
  hasReadyDocuments: boolean;
  scoredCandidates: RerankedCandidate[];
  minScoreOverride?: number;
}): GateDecision {
  const config = getConfig();
  const minScore = params.minScoreOverride ?? config.RAG_MIN_RERANK_SCORE;

  if (!params.hasReadyDocuments) {
    return {
      pass: false,
      reason: 'no_documents',
      bestScore: 0,
      closestPassages: [],
    };
  }

  if (params.scoredCandidates.length === 0) {
    return {
      pass: false,
      reason: 'no_match',
      bestScore: 0,
      closestPassages: [],
    };
  }

  const bestScore = params.scoredCandidates[0]?.rerankScore ?? 0;
  const closestPassages = toClosestPassages(params.scoredCandidates, 3);

  if (bestScore < minScore) {
    return {
      pass: false,
      reason: 'weak_evidence',
      bestScore,
      closestPassages,
    };
  }

  const topDocId = params.scoredCandidates[0]?.documentId;
  const minRelativeScore = Math.max(minScore, bestScore * 0.35);
  const aboveFloor = params.scoredCandidates.filter((c) => c.rerankScore >= minScore);
  const relativeSelected = aboveFloor.filter((c) => c.rerankScore >= minRelativeScore);
  const sameDocFloor = topDocId ? aboveFloor.filter((c) => c.documentId === topDocId) : aboveFloor;
  const minCount = Math.min(3, sameDocFloor.length, config.RAG_TOP_K);
  const selectedIds = new Set(relativeSelected.map((c) => c.chunkId));
  const padded = [...relativeSelected];
  for (const candidate of sameDocFloor) {
    if (padded.length >= minCount) {
      break;
    }
    if (!selectedIds.has(candidate.chunkId)) {
      selectedIds.add(candidate.chunkId);
      padded.push(candidate);
    }
  }
  const selected = padded.slice(0, config.RAG_TOP_K);

  return {
    pass: true,
    bestScore,
    selected,
    closestPassages,
  };
}
