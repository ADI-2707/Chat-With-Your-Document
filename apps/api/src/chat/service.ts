import { performance } from 'node:perf_hooks';
import {
  ERROR_MESSAGES,
  type CitationDto,
  type ClosestPassageDto,
  type ConversationDetail,
  type MessageDto,
  type PaginatedConversations,
  type PaginatedMessages,
  type SseFinalEvent,
  type SseSourceItem,
  type UnverifiedSentence,
} from '@lens/shared';
import { and, asc, desc, eq, inArray, lt, or } from 'drizzle-orm';
import { withUser, type Tx } from '../db/client.js';
import { citations, conversations, documents, messages } from '../db/schema.js';
import { AppError } from '../http/errors.js';
import { decodeTimestampCursor, encodeTimestampCursor } from '../http/pagination.js';
import { logger } from '../log.js';
import { verifyGeneratedAnswer } from '../rag/citations.js';
import { evaluateEvidenceGate, toClosestPassages } from '../rag/gate.js';
import { streamLlmAnswer } from '../rag/generate.js';
import { buildRagPrompt, type PromptHistoryTurn } from '../rag/prompt.js';
import {
  buildSummaryPrompt,
  detectSummaryIntent,
  getCachedVersionSummary,
  listReadyDocumentsForSummary,
  saveCachedVersionSummary,
  selectMultiDocSummarySources,
  selectSummarySourcesForDocument,
  type ReadySummaryDocument,
  type SelectedSummarySources,
} from '../rag/summarize.js';
import { rerankCandidates } from '../rag/rerank.js';
import { buildRetrievalQuery, retrieveCandidates } from '../rag/retrieve.js';

export async function listConversations(
  userId: string,
  params: { limit?: number; cursor?: string } = {},
): Promise<PaginatedConversations> {
  const limit = params.limit ?? 20;
  const cursor = params.cursor ? decodeTimestampCursor(params.cursor) : null;

  return withUser(userId, async (tx) => {
    const whereClause = cursor
      ? and(
          eq(conversations.userId, userId),
          or(
            lt(conversations.updatedAt, cursor.timestamp),
            and(eq(conversations.updatedAt, cursor.timestamp), lt(conversations.id, cursor.id)),
          ),
        )
      : eq(conversations.userId, userId);

    const rows = await tx
      .select()
      .from(conversations)
      .where(whereClause)
      .orderBy(desc(conversations.updatedAt), desc(conversations.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        title: row.title,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      nextCursor: hasMore && lastRow ? encodeTimestampCursor(lastRow.updatedAt, lastRow.id) : null,
    };
  });
}

export async function createConversation(userId: string): Promise<{ id: string }> {
  return withUser(userId, async (tx) => {
    const [created] = await tx
      .insert(conversations)
      .values({ userId })
      .returning({ id: conversations.id });
    if (!created) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }
    return created;
  });
}

async function hydrateMessagesWithCitations(
  tx: Tx,
  userId: string,
  msgRows: Array<typeof messages.$inferSelect>,
): Promise<MessageDto[]> {
  const msgIds = msgRows.map((m) => m.id);
  const citationByMsg = new Map<string, CitationDto[]>();

  if (msgIds.length > 0) {
    const citRows = await tx
      .select({
        id: citations.id,
        messageId: citations.messageId,
        marker: citations.marker,
        documentId: citations.documentId,
        versionId: citations.versionId,
        chunkId: citations.chunkId,
        documentTitle: citations.documentTitle,
        versionNo: citations.versionNo,
        pageFrom: citations.pageFrom,
        pageTo: citations.pageTo,
        snippet: citations.snippet,
        currentVersionId: documents.currentVersionId,
      })
      .from(citations)
      .leftJoin(documents, eq(citations.documentId, documents.id))
      .where(and(eq(citations.userId, userId), inArray(citations.messageId, msgIds)))
      .orderBy(asc(citations.marker));

    for (const row of citRows) {
      const list = citationByMsg.get(row.messageId) ?? [];
      const superseded = Boolean(
        row.documentId &&
        row.versionId &&
        row.currentVersionId &&
        row.currentVersionId !== row.versionId,
      );
      list.push({
        id: row.id,
        marker: row.marker,
        documentId: row.documentId,
        versionId: row.versionId,
        chunkId: row.chunkId,
        documentTitle: row.documentTitle,
        versionNo: row.versionNo,
        pageFrom: row.pageFrom,
        pageTo: row.pageTo,
        snippet: row.snippet,
        superseded,
      });
      citationByMsg.set(row.messageId, list);
    }
  }

  return msgRows.map((m) => ({
    id: m.id,
    role: m.role,
    kind: m.kind,
    content: m.content,
    scopeDocumentIds: m.scopeDocumentIds,
    citations: citationByMsg.get(m.id) ?? [],
    unverifiedSentences: m.unverifiedSentences,
    closestPassages: m.closestPassages,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function getConversationDetail(
  userId: string,
  conversationId: string,
  params: { limit?: number } = {},
): Promise<ConversationDetail> {
  return withUser(userId, async (tx) => {
    const [conv] = await tx
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);

    if (!conv) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    if (params.limit !== undefined) {
      const rowsDesc = await tx
        .select()
        .from(messages)
        .where(and(eq(messages.conversationId, conv.id), eq(messages.userId, userId)))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(params.limit + 1);

      const hasMore = rowsDesc.length > params.limit;
      const pageDesc = hasMore ? rowsDesc.slice(0, params.limit) : rowsDesc;
      const oldestInPage = pageDesc[pageDesc.length - 1];
      const mappedMessages = await hydrateMessagesWithCitations(
        tx,
        userId,
        [...pageDesc].reverse(),
      );

      return {
        conversation: {
          id: conv.id,
          title: conv.title,
          createdAt: conv.createdAt.toISOString(),
          updatedAt: conv.updatedAt.toISOString(),
        },
        messages: mappedMessages,
        nextCursor:
          hasMore && oldestInPage
            ? encodeTimestampCursor(oldestInPage.createdAt, oldestInPage.id)
            : null,
      };
    }

    const msgRows = await tx
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, conv.id), eq(messages.userId, userId)))
      .orderBy(asc(messages.createdAt), asc(messages.id));

    const mappedMessages = await hydrateMessagesWithCitations(tx, userId, msgRows);

    return {
      conversation: {
        id: conv.id,
        title: conv.title,
        createdAt: conv.createdAt.toISOString(),
        updatedAt: conv.updatedAt.toISOString(),
      },
      messages: mappedMessages,
      nextCursor: null,
    };
  });
}

export async function listConversationMessages(
  userId: string,
  conversationId: string,
  params: { limit?: number; before?: string } = {},
): Promise<PaginatedMessages> {
  const limit = params.limit ?? 30;
  const cursor = params.before ? decodeTimestampCursor(params.before) : null;

  return withUser(userId, async (tx) => {
    const [conv] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);

    if (!conv) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    const whereClause = cursor
      ? and(
          eq(messages.conversationId, conv.id),
          eq(messages.userId, userId),
          or(
            lt(messages.createdAt, cursor.timestamp),
            and(eq(messages.createdAt, cursor.timestamp), lt(messages.id, cursor.id)),
          ),
        )
      : and(eq(messages.conversationId, conv.id), eq(messages.userId, userId));

    const rowsDesc = await tx
      .select()
      .from(messages)
      .where(whereClause)
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1);

    const hasMore = rowsDesc.length > limit;
    const pageDesc = hasMore ? rowsDesc.slice(0, limit) : rowsDesc;
    const oldestInPage = pageDesc[pageDesc.length - 1];
    const items = await hydrateMessagesWithCitations(tx, userId, [...pageDesc].reverse());

    return {
      items,
      nextCursor:
        hasMore && oldestInPage
          ? encodeTimestampCursor(oldestInPage.createdAt, oldestInPage.id)
          : null,
    };
  });
}

export async function deleteConversation(userId: string, conversationId: string): Promise<void> {
  await withUser(userId, async (tx) => {
    const deleted = await tx
      .delete(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .returning({ id: conversations.id });
    if (deleted.length === 0) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }
  });
}

export async function assertConversationExists(
  userId: string,
  conversationId: string,
): Promise<void> {
  const exists = await withUser(userId, async (tx) => {
    const rows = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);
    return rows.length > 0;
  });
  if (!exists) {
    throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
  }
}

export async function persistAssistantAnswer(params: {
  userId: string;
  conversationId: string;
  kind: 'answer' | 'not_found' | 'fallback_passages';
  content: string;
  scopeDocumentIds?: string[];
  unverifiedSentences?: UnverifiedSentence[];
  closestPassages?: ClosestPassageDto[];
  citations: Array<{
    marker: number;
    documentId: string | null;
    versionId: string | null;
    chunkId: string | null;
    documentTitle: string | null;
    versionNo: number | null;
    pageFrom: number | null;
    pageTo: number | null;
    snippet: string | null;
  }>;
}): Promise<{ messageId: string; citations: CitationDto[] }> {
  return withUser(params.userId, async (tx) => {
    const [msg] = await tx
      .insert(messages)
      .values({
        userId: params.userId,
        conversationId: params.conversationId,
        role: 'assistant',
        kind: params.kind,
        content: params.content,
        scopeDocumentIds: params.scopeDocumentIds ?? null,
        unverifiedSentences: params.unverifiedSentences ?? [],
        closestPassages: params.closestPassages ?? [],
      })
      .returning({ id: messages.id });

    if (!msg) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }

    const insertedCitations: CitationDto[] = [];
    if (params.citations.length > 0) {
      const rows = await tx
        .insert(citations)
        .values(
          params.citations.map((c) => ({
            userId: params.userId,
            messageId: msg.id,
            marker: c.marker,
            documentId: c.documentId,
            versionId: c.versionId,
            chunkId: c.chunkId,
            documentTitle: c.documentTitle,
            versionNo: c.versionNo,
            pageFrom: c.pageFrom,
            pageTo: c.pageTo,
            snippet: c.snippet,
          })),
        )
        .returning();

      for (const row of rows) {
        insertedCitations.push({
          id: row.id,
          marker: row.marker,
          documentId: row.documentId,
          versionId: row.versionId,
          chunkId: row.chunkId,
          documentTitle: row.documentTitle,
          versionNo: row.versionNo,
          pageFrom: row.pageFrom,
          pageTo: row.pageTo,
          snippet: row.snippet,
          superseded: false,
        });
      }
    }

    return { messageId: msg.id, citations: insertedCitations };
  });
}

async function executeSummaryStream(params: {
  userId: string;
  conversationId: string;
  question: string;
  documentIds?: string[];
  docs: ReadySummaryDocument[];
  selected: SelectedSummarySources;
  startMs: number;
  signal?: AbortSignal;
  sendEvent: (event: string, data: unknown) => void;
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
  onVerifiedAnswer?: (content: string, citations: CitationDto[]) => Promise<void>;
}): Promise<SseFinalEvent | null> {
  if (params.selected.candidates.length === 0) {
    const content = "I couldn't find this in your documents.";
    const saved = await persistAssistantAnswer({
      userId: params.userId,
      conversationId: params.conversationId,
      kind: 'not_found',
      content,
      scopeDocumentIds: params.documentIds,
      citations: [],
    });
    const finalPayload: SseFinalEvent = {
      messageId: saved.messageId,
      kind: 'not_found',
      content,
      citations: [],
      unverifiedSentences: [],
      closestPassages: [],
      reason: 'no_match',
    };
    params.sendEvent('final', finalPayload);
    return finalPayload;
  }

  const prompt = await buildSummaryPrompt({
    docs: params.docs,
    candidates: params.selected.candidates,
    coverageMode: params.selected.coverageMode,
    totalDocumentCount: params.selected.totalDocumentCount,
    question: params.question,
  });

  const sourceItems: SseSourceItem[] = prompt.includedSources.map((s) => ({
    marker: s.marker,
    documentId: s.candidate.documentId,
    title: s.candidate.documentTitle,
    versionNo: s.candidate.versionNo,
    pageFrom: s.candidate.pageFrom,
    pageTo: s.candidate.pageTo,
    snippet: s.candidate.content.slice(0, 400),
  }));
  params.sendEvent('sources', sourceItems);
  params.sendEvent('status', { stage: 'writing' });

  const llmStart = performance.now();
  const generated = await streamLlmAnswer({
    messages: prompt.messages,
    sources: prompt.includedSources,
    signal: params.signal,
    onToken: (t) => params.sendEvent('token', { t }),
    llmBaseUrlOverride: params.llmBaseUrlOverride,
    llmApiKeyOverride: params.llmApiKeyOverride,
  });

  if (generated.aborted) {
    return null;
  }

  const verified = verifyGeneratedAnswer({
    rawText: generated.text,
    sources: prompt.includedSources,
    initialMode: generated.mode,
  });

  const closestPassages =
    verified.kind === 'not_found' ? toClosestPassages(params.selected.candidates, 3) : [];

  const saved = await persistAssistantAnswer({
    userId: params.userId,
    conversationId: params.conversationId,
    kind: verified.kind,
    content: verified.content,
    scopeDocumentIds: params.documentIds,
    unverifiedSentences: verified.unverifiedSentences,
    closestPassages,
    citations: verified.citations,
  });

  if (verified.kind === 'answer' && saved.citations.length > 0 && params.onVerifiedAnswer) {
    await params.onVerifiedAnswer(verified.content, saved.citations);
  }

  logger.info(
    {
      userId: params.userId,
      conversationId: params.conversationId,
      docCount: params.docs.length,
      coverageMode: params.selected.coverageMode,
      cacheHit: false,
      kind: verified.kind,
      llmMs: Math.round(performance.now() - llmStart),
      totalMs: Math.round(performance.now() - params.startMs),
    },
    'Document summary completed',
  );

  const finalPayload: SseFinalEvent = {
    messageId: saved.messageId,
    kind: verified.kind,
    content: verified.content,
    citations: saved.citations,
    unverifiedSentences: verified.unverifiedSentences,
    ...(verified.kind === 'not_found'
      ? {
          closestPassages,
          reason: verified.downgradedUncited ? 'uncited' : 'weak_evidence',
        }
      : {}),
  };

  params.sendEvent('final', finalPayload);
  return finalPayload;
}

async function runSingleDocumentSummaryTurn(params: {
  userId: string;
  conversationId: string;
  question: string;
  documentIds?: string[];
  targetDoc: ReadySummaryDocument;
  startMs: number;
  signal?: AbortSignal;
  sendEvent: (event: string, data: unknown) => void;
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
}): Promise<SseFinalEvent | null> {
  const cached = await getCachedVersionSummary(params.userId, params.targetDoc.versionId);
  if (cached) {
    const sourceItems: SseSourceItem[] = cached.citations.map((c) => ({
      marker: c.marker,
      documentId: c.documentId,
      title: c.documentTitle,
      versionNo: c.versionNo,
      pageFrom: c.pageFrom,
      pageTo: c.pageTo,
      snippet: c.snippet.slice(0, 400),
    }));
    params.sendEvent('sources', sourceItems);
    params.sendEvent('status', { stage: 'writing' });
    params.sendEvent('token', { t: cached.content });

    const saved = await persistAssistantAnswer({
      userId: params.userId,
      conversationId: params.conversationId,
      kind: 'answer',
      content: cached.content,
      scopeDocumentIds: params.documentIds,
      citations: cached.citations,
    });

    logger.info(
      {
        userId: params.userId,
        conversationId: params.conversationId,
        documentId: params.targetDoc.documentId,
        versionId: params.targetDoc.versionId,
        cacheHit: true,
        totalMs: Math.round(performance.now() - params.startMs),
      },
      'Document summary cache hit',
    );

    const finalPayload: SseFinalEvent = {
      messageId: saved.messageId,
      kind: 'answer',
      content: cached.content,
      citations: saved.citations,
      unverifiedSentences: [],
    };
    params.sendEvent('final', finalPayload);
    return finalPayload;
  }

  params.sendEvent('status', { stage: 'reading' });
  const selected = await selectSummarySourcesForDocument(params.userId, params.targetDoc);
  return executeSummaryStream({
    userId: params.userId,
    conversationId: params.conversationId,
    question: params.question,
    documentIds: params.documentIds,
    docs: [params.targetDoc],
    selected,
    startMs: params.startMs,
    signal: params.signal,
    sendEvent: params.sendEvent,
    llmBaseUrlOverride: params.llmBaseUrlOverride,
    llmApiKeyOverride: params.llmApiKeyOverride,
    onVerifiedAnswer: async (content, verifiedCitations) => {
      await saveCachedVersionSummary({
        userId: params.userId,
        documentId: params.targetDoc.documentId,
        versionId: params.targetDoc.versionId,
        coverageMode: selected.coverageMode,
        chunkCount: selected.totalChunkCount,
        content,
        citations: verifiedCitations.map((c) => ({
          marker: c.marker,
          documentId: c.documentId ?? params.targetDoc.documentId,
          versionId: c.versionId ?? params.targetDoc.versionId,
          chunkId: c.chunkId,
          documentTitle: c.documentTitle ?? params.targetDoc.documentTitle,
          versionNo: c.versionNo ?? params.targetDoc.versionNo,
          pageFrom: c.pageFrom,
          pageTo: c.pageTo,
          snippet: c.snippet ?? '',
        })),
      });
    },
  });
}

export async function runChatTurn(params: {
  userId: string;
  conversationId: string;
  content: string;
  documentIds?: string[];
  signal?: AbortSignal;
  sendEvent: (event: string, data: unknown) => void;
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
}): Promise<SseFinalEvent | null> {
  const startMs = performance.now();

  const context = await withUser(params.userId, async (tx) => {
    const [conv] = await tx
      .select()
      .from(conversations)
      .where(
        and(eq(conversations.id, params.conversationId), eq(conversations.userId, params.userId)),
      )
      .limit(1);

    if (!conv) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    const priorMsgs = await tx
      .select({
        role: messages.role,
        content: messages.content,
        kind: messages.kind,
      })
      .from(messages)
      .where(and(eq(messages.conversationId, conv.id), eq(messages.userId, params.userId)))
      .orderBy(asc(messages.createdAt));

    if (priorMsgs.length === 0 && conv.title === 'New conversation') {
      await tx
        .update(conversations)
        .set({ title: params.content.slice(0, 60), updatedAt: new Date() })
        .where(and(eq(conversations.id, conv.id), eq(conversations.userId, params.userId)));
    } else {
      await tx
        .update(conversations)
        .set({ updatedAt: new Date() })
        .where(and(eq(conversations.id, conv.id), eq(conversations.userId, params.userId)));
    }

    await tx.insert(messages).values({
      userId: params.userId,
      conversationId: conv.id,
      role: 'user',
      content: params.content,
      scopeDocumentIds: params.documentIds ?? null,
    });

    const usableHistory: PromptHistoryTurn[] = priorMsgs
      .filter((m) => m.kind !== 'redacted')
      .slice(-4)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const previousUser = [...priorMsgs].reverse().find((m) => m.role === 'user')?.content;
    return { history: usableHistory, previousUser };
  });

  params.sendEvent('status', { stage: 'searching' });

  if (detectSummaryIntent(params.content)) {
    const readyDocs = await listReadyDocumentsForSummary(params.userId, params.documentIds);
    if (readyDocs.length === 0) {
      const refusalContent = 'Upload a document to start asking questions.';
      const saved = await persistAssistantAnswer({
        userId: params.userId,
        conversationId: params.conversationId,
        kind: 'not_found',
        content: refusalContent,
        scopeDocumentIds: params.documentIds,
        citations: [],
      });
      const finalPayload: SseFinalEvent = {
        messageId: saved.messageId,
        kind: 'not_found',
        content: refusalContent,
        citations: [],
        unverifiedSentences: [],
        closestPassages: [],
        reason: 'no_documents',
      };
      params.sendEvent('final', finalPayload);
      return finalPayload;
    }

    if (readyDocs.length === 1 && readyDocs[0]) {
      return runSingleDocumentSummaryTurn({
        userId: params.userId,
        conversationId: params.conversationId,
        question: params.content,
        documentIds: params.documentIds,
        targetDoc: readyDocs[0],
        startMs,
        signal: params.signal,
        sendEvent: params.sendEvent,
        llmBaseUrlOverride: params.llmBaseUrlOverride,
        llmApiKeyOverride: params.llmApiKeyOverride,
      });
    }

    params.sendEvent('status', { stage: 'reading' });
    const multi = await selectMultiDocSummarySources(params.userId, readyDocs);
    return executeSummaryStream({
      userId: params.userId,
      conversationId: params.conversationId,
      question: params.content,
      documentIds: params.documentIds,
      docs: multi.includedDocs,
      selected: multi.selection,
      startMs,
      signal: params.signal,
      sendEvent: params.sendEvent,
      llmBaseUrlOverride: params.llmBaseUrlOverride,
      llmApiKeyOverride: params.llmApiKeyOverride,
    });
  }

  const retrievalQuery = buildRetrievalQuery(params.content, context.previousUser);
  const retrieved = await retrieveCandidates({
    userId: params.userId,
    query: retrievalQuery,
    scopeDocumentIds: params.documentIds,
  });

  params.sendEvent('status', { stage: 'reading' });

  const scored = await rerankCandidates(retrievalQuery, retrieved.candidates);
  const gate = evaluateEvidenceGate({
    hasReadyDocuments: retrieved.hasReadyDocuments,
    scoredCandidates: scored,
  });

  logger.info(
    {
      userId: params.userId,
      conversationId: params.conversationId,
      candidateCount: retrieved.candidates.length,
      bestRerankScore: Math.round(gate.bestScore * 1000) / 1000,
      gatePass: gate.pass,
    },
    'RAG retrieval and gate completed',
  );

  if (!gate.pass) {
    const refusalContent =
      gate.reason === 'no_documents'
        ? 'Upload a document to start asking questions.'
        : "I couldn't find this in your documents.";

    const saved = await withUser(params.userId, async (tx) => {
      const [msg] = await tx
        .insert(messages)
        .values({
          userId: params.userId,
          conversationId: params.conversationId,
          role: 'assistant',
          kind: 'not_found',
          content: refusalContent,
          scopeDocumentIds: params.documentIds ?? null,
          closestPassages: gate.closestPassages,
        })
        .returning({ id: messages.id });
      return msg;
    });

    const finalPayload: SseFinalEvent = {
      messageId: saved?.id ?? params.conversationId,
      kind: 'not_found',
      content: refusalContent,
      citations: [],
      unverifiedSentences: [],
      closestPassages: gate.closestPassages,
      reason: gate.reason,
    };
    params.sendEvent('final', finalPayload);
    return finalPayload;
  }

  const prompt = await buildRagPrompt({
    question: params.content,
    candidates: gate.selected,
    history: context.history,
  });

  const sourceItems: SseSourceItem[] = prompt.includedSources.map((s) => ({
    marker: s.marker,
    documentId: s.candidate.documentId,
    title: s.candidate.documentTitle,
    versionNo: s.candidate.versionNo,
    pageFrom: s.candidate.pageFrom,
    pageTo: s.candidate.pageTo,
    snippet: s.candidate.content.slice(0, 400),
  }));
  params.sendEvent('sources', sourceItems);
  params.sendEvent('status', { stage: 'writing' });

  const llmStart = performance.now();
  const generated = await streamLlmAnswer({
    messages: prompt.messages,
    sources: prompt.includedSources,
    signal: params.signal,
    onToken: (t) => params.sendEvent('token', { t }),
    llmBaseUrlOverride: params.llmBaseUrlOverride,
    llmApiKeyOverride: params.llmApiKeyOverride,
  });

  if (generated.aborted) {
    return null;
  }

  const verified = verifyGeneratedAnswer({
    rawText: generated.text,
    sources: prompt.includedSources,
    initialMode: generated.mode,
  });

  if (verified.invalidMarkerCount > 0) {
    logger.warn(
      { invalidMarkerCount: verified.invalidMarkerCount },
      'Removed invalid citation markers from model output',
    );
  }

  const closestPassages = verified.kind === 'not_found' ? gate.closestPassages : [];

  const savedResult = await persistAssistantAnswer({
    userId: params.userId,
    conversationId: params.conversationId,
    kind: verified.kind,
    content: verified.content,
    scopeDocumentIds: params.documentIds,
    unverifiedSentences: verified.unverifiedSentences,
    closestPassages,
    citations: verified.citations,
  });

  logger.info(
    {
      userId: params.userId,
      conversationId: params.conversationId,
      kind: verified.kind,
      citationCount: savedResult.citations.length,
      llmMs: Math.round(performance.now() - llmStart),
      totalMs: Math.round(performance.now() - startMs),
    },
    'Chat turn completed',
  );

  const finalPayload: SseFinalEvent = {
    messageId: savedResult.messageId,
    kind: verified.kind,
    content: verified.content,
    citations: savedResult.citations,
    unverifiedSentences: verified.unverifiedSentences,
    ...(verified.kind === 'not_found'
      ? {
          closestPassages,
          reason: verified.downgradedUncited ? 'uncited' : 'weak_evidence',
        }
      : {}),
  };

  params.sendEvent('final', finalPayload);
  return finalPayload;
}
