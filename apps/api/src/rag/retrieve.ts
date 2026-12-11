import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import pgvector from 'pgvector';
import { getConfig } from '../config.js';
import { withUser } from '../db/client.js';
import { chunks, documentVersions, documents } from '../db/schema.js';
import { embedQuery } from '../ingest/embed.js';

export interface RetrievedCandidate {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionId: string;
  versionNo: number;
  kind: 'text' | 'table';
  headingPath: string;
  pageFrom: number | null;
  pageTo: number | null;
  content: string;
  embedText: string;
  tokenCount: number;
  rrfScore: number;
}

export interface RetrievalResult {
  hasReadyDocuments: boolean;
  candidates: RetrievedCandidate[];
}

const FOLLOW_UP_PREFIX = /^(and|also|or|what about|how about|what of|how of)\b/i;
const ANAPHORIC_REFERENCE =
  /\b(it|its|they|them|their|theirs|that|this|these|those|he|she|his|her|such|same|above|former|latter)\b/i;
const DOC_DEICTIC_PHRASE =
  /\bthis\s+(?:doc|document|file|pdf|report|contract|policy|manual|notice)\b/gi;

export function buildRetrievalQuery(
  currentQuestion: string,
  previousUserQuestion?: string,
): string {
  const trimmed = currentQuestion.trim();
  if (!previousUserQuestion || !previousUserQuestion.trim()) {
    return trimmed;
  }
  const withoutDocDeictic = trimmed.replace(DOC_DEICTIC_PHRASE, ' ');
  if (FOLLOW_UP_PREFIX.test(trimmed) || ANAPHORIC_REFERENCE.test(withoutDocDeictic)) {
    return `${previousUserQuestion.trim()} ${trimmed}`;
  }
  return trimmed;
}

export function reciprocalRankFusion(
  rankedLists: string[][],
  k = 60,
  limit = 30,
): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();

  for (const list of rankedLists) {
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      if (!id) {
        continue;
      }
      const rank = i + 1;
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank));
    }
  }

  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export async function retrieveCandidates(params: {
  userId: string;
  query: string;
  scopeDocumentIds?: string[];
}): Promise<RetrievalResult> {
  const config = getConfig();
  const limit = config.RAG_CANDIDATES;
  const scope =
    params.scopeDocumentIds && params.scopeDocumentIds.length > 0 ? params.scopeDocumentIds : null;

  const readyCheck = await withUser(params.userId, async (tx) => {
    const conditions = [eq(documents.userId, params.userId), isNotNull(documents.currentVersionId)];
    if (scope) {
      conditions.push(inArray(documents.id, scope));
    }
    const rows = await tx
      .select({ id: documents.id })
      .from(documents)
      .where(and(...conditions))
      .limit(1);
    return rows.length > 0;
  });

  if (!readyCheck) {
    return { hasReadyDocuments: false, candidates: [] };
  }

  const queryVector = await embedQuery(params.query);
  const vectorLiteral = pgvector.toSql(queryVector);

  return withUser(params.userId, async (tx) => {
    const scopeFilter = scope
      ? sql`AND c.document_id IN (${sql.join(
          scope.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})`
      : sql``;

    const vectorRows = await tx.execute<{ id: string }>(sql`
      SELECT c.id
      FROM chunks c
      JOIN documents d ON d.id = c.document_id AND d.current_version_id = c.version_id
      WHERE c.user_id = ${params.userId}::uuid
        ${scopeFilter}
      ORDER BY c.embedding <=> ${vectorLiteral}::vector
      LIMIT ${limit}
    `);

    const ftsRows = await tx.execute<{ id: string }>(sql`
      SELECT c.id
      FROM chunks c
      JOIN documents d ON d.id = c.document_id AND d.current_version_id = c.version_id,
           websearch_to_tsquery('english', ${params.query}) q
      WHERE c.user_id = ${params.userId}::uuid
        AND c.tsv @@ q
        ${scopeFilter}
      ORDER BY ts_rank_cd(c.tsv, q) DESC
      LIMIT ${limit}
    `);

    const vectorIds = vectorRows.rows.map((r) => r.id);
    const ftsIds = ftsRows.rows.map((r) => r.id);

    const fused = reciprocalRankFusion([vectorIds, ftsIds], 60, limit);
    if (fused.length === 0) {
      return { hasReadyDocuments: true, candidates: [] };
    }

    const fusedIds = fused.map((item) => item.id);
    const scoreMap = new Map(fused.map((item) => [item.id, item.score]));

    const chunkRows = await tx
      .select({
        chunkId: chunks.id,
        documentId: chunks.documentId,
        documentTitle: documents.title,
        versionId: chunks.versionId,
        versionNo: documentVersions.versionNo,
        kind: chunks.kind,
        headingPath: chunks.headingPath,
        pageFrom: chunks.pageFrom,
        pageTo: chunks.pageTo,
        content: chunks.content,
        embedText: chunks.embedText,
        tokenCount: chunks.tokenCount,
      })
      .from(chunks)
      .innerJoin(
        documents,
        and(eq(documents.id, chunks.documentId), eq(documents.currentVersionId, chunks.versionId)),
      )
      .innerJoin(documentVersions, eq(documentVersions.id, chunks.versionId))
      .where(and(eq(chunks.userId, params.userId), inArray(chunks.id, fusedIds)));

    const byId = new Map(chunkRows.map((row) => [row.chunkId, row]));
    const candidates: RetrievedCandidate[] = [];

    for (const id of fusedIds) {
      const row = byId.get(id);
      if (!row) {
        continue;
      }
      candidates.push({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        versionId: row.versionId,
        versionNo: row.versionNo,
        kind: row.kind === 'table' ? 'table' : 'text',
        headingPath: row.headingPath,
        pageFrom: row.pageFrom,
        pageTo: row.pageTo,
        content: row.content,
        embedText: row.embedText,
        tokenCount: row.tokenCount,
        rrfScore: scoreMap.get(id) ?? 0,
      });
    }

    return { hasReadyDocuments: true, candidates };
  });
}
