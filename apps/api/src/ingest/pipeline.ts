import { performance } from 'node:perf_hooks';
import { and, eq, ne } from 'drizzle-orm';
import { withUser } from '../db/client.js';
import { chunks, documentSummaries, documentVersions, documents } from '../db/schema.js';
import { logger } from '../log.js';
import { chunkBlocks } from './chunk.js';
import { embedPassages } from './embed.js';
import type { ClaimedJob } from './jobs.js';
import { parseDocx } from './parseDocx.js';
import { parsePdf } from './parsePdf.js';
import { parseTextDocument } from './parseText.js';
import type { ParsedDocument } from './types.js';

const CHUNK_INSERT_BATCH = 100;

async function parseByMime(mimeType: string, bytes: Buffer): Promise<ParsedDocument> {
  if (mimeType === 'application/pdf') {
    return parsePdf(bytes);
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return parseDocx(bytes);
  }
  if (mimeType === 'text/markdown') {
    return parseTextDocument(bytes, true);
  }
  return parseTextDocument(bytes, false);
}

export async function processIngestionJob(job: ClaimedJob): Promise<void> {
  const loaded = await withUser(job.userId, async (tx) => {
    const rows = await tx
      .select({
        versionId: documentVersions.id,
        documentId: documentVersions.documentId,
        mimeType: documentVersions.mimeType,
        fileBytes: documentVersions.fileBytes,
        documentTitle: documents.title,
      })
      .from(documentVersions)
      .innerJoin(documents, eq(documentVersions.documentId, documents.id))
      .where(and(eq(documentVersions.id, job.versionId), eq(documentVersions.userId, job.userId)))
      .limit(1);

    const row = rows[0];
    if (!row || !row.fileBytes) {
      return null;
    }

    await tx
      .update(documentVersions)
      .set({ status: 'processing', errorCode: null })
      .where(and(eq(documentVersions.id, job.versionId), eq(documentVersions.userId, job.userId)));

    return row;
  });

  if (!loaded || !loaded.fileBytes) {
    logger.info({ jobId: job.id, versionId: job.versionId }, 'Document gone before processing');
    return;
  }

  const parseStart = performance.now();
  const parsed = await parseByMime(loaded.mimeType, loaded.fileBytes);
  const chunked = await chunkBlocks({
    documentTitle: loaded.documentTitle,
    blocks: parsed.blocks,
  });
  const parseMs = Math.round(performance.now() - parseStart);

  if (chunked.chunks.length === 0) {
    throw new Error('INGEST_CODE:EMPTY_DOCUMENT');
  }

  const embedStart = performance.now();
  const vectors = await embedPassages(chunked.chunks.map((c) => c.embedText));
  const embedMs = Math.round(performance.now() - embedStart);

  const combinedWarnings = [...parsed.warnings, ...chunked.warnings];

  await withUser(job.userId, async (tx) => {
    const docCheck = await tx
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.id, loaded.documentId), eq(documents.userId, job.userId)))
      .for('update');

    if (docCheck.length === 0) {
      logger.info(
        { jobId: job.id, documentId: loaded.documentId },
        'Document deleted during ingestion; skipping commit',
      );
      return;
    }

    const versionCheck = await tx
      .select({ id: documentVersions.id })
      .from(documentVersions)
      .where(
        and(eq(documentVersions.id, loaded.versionId), eq(documentVersions.userId, job.userId)),
      )
      .limit(1);

    if (versionCheck.length === 0) {
      return;
    }

    for (let i = 0; i < chunked.chunks.length; i += CHUNK_INSERT_BATCH) {
      const slice = chunked.chunks.slice(i, i + CHUNK_INSERT_BATCH);
      await tx.insert(chunks).values(
        slice.map((chunk, offset) => {
          const vector = vectors[i + offset];
          if (!vector) {
            throw new Error('Missing embedding vector for chunk');
          }
          return {
            userId: job.userId,
            documentId: loaded.documentId,
            versionId: loaded.versionId,
            ord: chunk.ord,
            kind: chunk.kind,
            headingPath: chunk.headingPath,
            pageFrom: chunk.pageFrom,
            pageTo: chunk.pageTo,
            content: chunk.content,
            embedText: chunk.embedText,
            tokenCount: chunk.tokenCount,
            embedding: vector,
          };
        }),
      );
    }

    await tx
      .update(documentVersions)
      .set({
        status: 'ready',
        readyAt: new Date(),
        pageCount: parsed.pageCount,
        warnings: combinedWarnings,
        outline: parsed.outline,
        errorCode: null,
      })
      .where(
        and(eq(documentVersions.id, loaded.versionId), eq(documentVersions.userId, job.userId)),
      );

    await tx
      .update(documentVersions)
      .set({
        status: 'superseded',
        fileBytes: null,
      })
      .where(
        and(
          eq(documentVersions.documentId, loaded.documentId),
          eq(documentVersions.userId, job.userId),
          ne(documentVersions.id, loaded.versionId),
          eq(documentVersions.status, 'ready'),
        ),
      );

    await tx
      .delete(chunks)
      .where(
        and(
          eq(chunks.documentId, loaded.documentId),
          eq(chunks.userId, job.userId),
          ne(chunks.versionId, loaded.versionId),
        ),
      );

    await tx
      .delete(documentSummaries)
      .where(
        and(
          eq(documentSummaries.documentId, loaded.documentId),
          eq(documentSummaries.userId, job.userId),
          ne(documentSummaries.versionId, loaded.versionId),
        ),
      );

    await tx
      .update(documents)
      .set({
        currentVersionId: loaded.versionId,
        updatedAt: new Date(),
      })
      .where(and(eq(documents.id, loaded.documentId), eq(documents.userId, job.userId)));
  });

  logger.info(
    {
      jobId: job.id,
      userId: job.userId,
      documentId: loaded.documentId,
      versionId: loaded.versionId,
      chunkCount: chunked.chunks.length,
      parseMs,
      embedMs,
    },
    'Document version ingested and activated',
  );
}
