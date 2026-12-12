import {
  ERROR_MESSAGES,
  MAX_DOCUMENTS_PER_USER,
  MAX_TOTAL_BYTES_PER_USER,
  type DocumentDetail,
  type DocumentListItem,
  type PaginatedDocuments,
  type UploadMode,
  type UploadResponse,
  type VersionSummary,
} from '@lens/shared';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { withUser, type Tx } from '../db/client.js';
import { citations, documentVersions, documents, jobs, messages } from '../db/schema.js';
import { AppError } from '../http/errors.js';
import { decodeTimestampCursor, encodeTimestampCursor } from '../http/pagination.js';
import {
  computeSha256,
  detectValidatedFileType,
  normalizeTitleKey,
  sanitizeFileName,
  stripKnownExtension,
} from './validate.js';

function toVersionSummary(row: typeof documentVersions.$inferSelect): VersionSummary {
  return {
    id: row.id,
    versionNo: row.versionNo,
    originalName: row.originalName,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    status: row.status,
    pageCount: row.pageCount,
    errorCode: row.errorCode,
    warnings: row.warnings,
    createdAt: row.createdAt.toISOString(),
    readyAt: row.readyAt ? row.readyAt.toISOString() : null,
  };
}

async function hydrateDocumentListItems(
  tx: Tx,
  docs: Array<typeof documents.$inferSelect>,
): Promise<DocumentListItem[]> {
  if (docs.length === 0) {
    return [];
  }

  const docIds = docs.map((d) => d.id);
  const versions = await tx
    .select({
      id: documentVersions.id,
      userId: documentVersions.userId,
      documentId: documentVersions.documentId,
      versionNo: documentVersions.versionNo,
      originalName: documentVersions.originalName,
      mimeType: documentVersions.mimeType,
      byteSize: documentVersions.byteSize,
      sha256: documentVersions.sha256,
      pageCount: documentVersions.pageCount,
      status: documentVersions.status,
      errorCode: documentVersions.errorCode,
      warnings: documentVersions.warnings,
      outline: documentVersions.outline,
      createdAt: documentVersions.createdAt,
      readyAt: documentVersions.readyAt,
    })
    .from(documentVersions)
    .where(inArray(documentVersions.documentId, docIds))
    .orderBy(desc(documentVersions.versionNo));

  const versionsByDoc = new Map<string, VersionSummary[]>();
  for (const ver of versions) {
    const summary: VersionSummary = {
      id: ver.id,
      versionNo: ver.versionNo,
      originalName: ver.originalName,
      mimeType: ver.mimeType,
      byteSize: ver.byteSize,
      status: ver.status,
      pageCount: ver.pageCount,
      errorCode: ver.errorCode,
      warnings: ver.warnings,
      createdAt: ver.createdAt.toISOString(),
      readyAt: ver.readyAt ? ver.readyAt.toISOString() : null,
    };
    const list = versionsByDoc.get(ver.documentId) ?? [];
    list.push(summary);
    versionsByDoc.set(ver.documentId, list);
  }

  return docs.map((doc) => {
    const docVersions = versionsByDoc.get(doc.id) ?? [];
    const currentVersion = doc.currentVersionId
      ? (docVersions.find((v) => v.id === doc.currentVersionId) ?? null)
      : null;
    const latestVersion = docVersions[0] ?? null;
    const processingVersion =
      latestVersion && latestVersion.id !== doc.currentVersionId ? latestVersion : null;

    return {
      id: doc.id,
      title: doc.title,
      currentVersion,
      processingVersion,
      updatedAt: doc.updatedAt.toISOString(),
    };
  });
}

export async function listDocuments(userId: string): Promise<DocumentListItem[]> {
  return withUser(userId, async (tx) => {
    const docs = await tx
      .select()
      .from(documents)
      .where(eq(documents.userId, userId))
      .orderBy(desc(documents.updatedAt), desc(documents.id));

    return hydrateDocumentListItems(tx, docs);
  });
}

export async function listDocumentsPage(
  userId: string,
  params: { limit?: number; cursor?: string } = {},
): Promise<PaginatedDocuments> {
  const limit = params.limit ?? 20;
  const cursor = params.cursor ? decodeTimestampCursor(params.cursor) : null;

  return withUser(userId, async (tx) => {
    const whereClause = cursor
      ? and(
          eq(documents.userId, userId),
          or(
            lt(documents.updatedAt, cursor.timestamp),
            and(eq(documents.updatedAt, cursor.timestamp), lt(documents.id, cursor.id)),
          ),
        )
      : eq(documents.userId, userId);

    const rows = await tx
      .select()
      .from(documents)
      .where(whereClause)
      .orderBy(desc(documents.updatedAt), desc(documents.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const items = await hydrateDocumentListItems(tx, pageRows);

    return {
      items,
      nextCursor: hasMore && lastRow ? encodeTimestampCursor(lastRow.updatedAt, lastRow.id) : null,
    };
  });
}

export async function getDocumentDetail(userId: string, docId: string): Promise<DocumentDetail> {
  return withUser(userId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .limit(1);

    if (!doc) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    const versions = await tx
      .select({
        id: documentVersions.id,
        userId: documentVersions.userId,
        documentId: documentVersions.documentId,
        versionNo: documentVersions.versionNo,
        originalName: documentVersions.originalName,
        mimeType: documentVersions.mimeType,
        byteSize: documentVersions.byteSize,
        sha256: documentVersions.sha256,
        pageCount: documentVersions.pageCount,
        status: documentVersions.status,
        errorCode: documentVersions.errorCode,
        warnings: documentVersions.warnings,
        outline: documentVersions.outline,
        createdAt: documentVersions.createdAt,
        readyAt: documentVersions.readyAt,
      })
      .from(documentVersions)
      .where(and(eq(documentVersions.documentId, doc.id), eq(documentVersions.userId, userId)))
      .orderBy(desc(documentVersions.versionNo));

    const activeVersion = doc.currentVersionId
      ? versions.find((v) => v.id === doc.currentVersionId)
      : versions[0];

    return {
      id: doc.id,
      title: doc.title,
      currentVersionId: doc.currentVersionId,
      outline: activeVersion?.outline ?? [],
      versions: versions.map((v) => ({
        id: v.id,
        versionNo: v.versionNo,
        originalName: v.originalName,
        mimeType: v.mimeType,
        byteSize: v.byteSize,
        status: v.status,
        pageCount: v.pageCount,
        errorCode: v.errorCode,
        warnings: v.warnings,
        createdAt: v.createdAt.toISOString(),
        readyAt: v.readyAt ? v.readyAt.toISOString() : null,
      })),
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  });
}

async function resolveUniqueTitleAndKey(
  tx: Tx,
  userId: string,
  baseTitle: string,
  baseKey: string,
): Promise<{ title: string; titleKey: string }> {
  const existing = await tx
    .select({ titleKey: documents.titleKey })
    .from(documents)
    .where(eq(documents.userId, userId));

  const keys = new Set(existing.map((row) => row.titleKey));
  if (!keys.has(baseKey)) {
    return { title: baseTitle, titleKey: baseKey };
  }

  let suffix = 2;
  while (keys.has(`${baseKey}-${suffix}`)) {
    suffix += 1;
  }
  return {
    title: `${baseTitle} (${suffix})`,
    titleKey: `${baseKey}-${suffix}`,
  };
}

export async function uploadDocument(params: {
  userId: string;
  buffer: Buffer;
  originalName: string;
  mode: UploadMode;
  documentId?: string;
}): Promise<{ status: number; body: UploadResponse }> {
  const mimeType = await detectValidatedFileType(params.buffer, params.originalName);
  const safeName = sanitizeFileName(params.originalName);
  const baseTitle = stripKnownExtension(safeName);
  const baseKey = normalizeTitleKey(safeName);
  const sha256 = computeSha256(params.buffer);

  return withUser(params.userId, async (tx) => {
    const userDocs = await tx
      .select({
        id: documents.id,
        title: documents.title,
        titleKey: documents.titleKey,
        currentVersionId: documents.currentVersionId,
      })
      .from(documents)
      .where(eq(documents.userId, params.userId));

    const byteSumRows = await tx
      .select({
        totalBytes: sql<number>`coalesce(sum(${documentVersions.byteSize}), 0)::int`,
      })
      .from(documentVersions)
      .where(
        and(eq(documentVersions.userId, params.userId), ne(documentVersions.status, 'superseded')),
      );
    const totalBytes = byteSumRows[0]?.totalBytes ?? 0;

    if (totalBytes + params.buffer.length > MAX_TOTAL_BYTES_PER_USER) {
      throw new AppError(422, 'LIMIT_REACHED', ERROR_MESSAGES.LIMIT_REACHED);
    }

    const activeDuplicates = await tx
      .select({ documentId: documentVersions.documentId })
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.userId, params.userId),
          eq(documentVersions.sha256, sha256),
          ne(documentVersions.status, 'superseded'),
          ne(documentVersions.status, 'failed'),
        ),
      )
      .limit(1);

    if (activeDuplicates.length > 0) {
      throw new AppError(409, 'DUPLICATE_FILE', ERROR_MESSAGES.DUPLICATE_FILE);
    }

    if (params.mode === 'auto') {
      const candidateDoc = userDocs.find((d) => d.titleKey === baseKey);
      if (candidateDoc) {
        const latestVerRows = await tx
          .select({ versionNo: documentVersions.versionNo })
          .from(documentVersions)
          .where(
            and(
              eq(documentVersions.documentId, candidateDoc.id),
              eq(documentVersions.userId, params.userId),
            ),
          )
          .orderBy(desc(documentVersions.versionNo))
          .limit(1);

        const currentVersionNo = latestVerRows[0]?.versionNo ?? 1;
        return {
          status: 200,
          body: {
            needsDecision: true,
            candidate: {
              documentId: candidateDoc.id,
              title: candidateDoc.title,
              currentVersionNo,
            },
          },
        };
      }
    }

    if (params.mode === 'new_version') {
      if (!params.documentId) {
        throw new AppError(400, 'VALIDATION', 'documentId is required for new_version mode.');
      }

      const targetRows = await tx
        .select({ id: documents.id })
        .from(documents)
        .where(and(eq(documents.id, params.documentId), eq(documents.userId, params.userId)))
        .for('update');

      const targetDoc = targetRows[0];
      if (!targetDoc) {
        throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
      }

      const maxVerRows = await tx
        .select({
          maxNo: sql<number>`coalesce(max(${documentVersions.versionNo}), 0)::int`,
        })
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.documentId, targetDoc.id),
            eq(documentVersions.userId, params.userId),
          ),
        );

      const nextVersionNo = (maxVerRows[0]?.maxNo ?? 0) + 1;
      const [insertedVer] = await tx
        .insert(documentVersions)
        .values({
          userId: params.userId,
          documentId: targetDoc.id,
          versionNo: nextVersionNo,
          originalName: safeName,
          mimeType,
          byteSize: params.buffer.length,
          sha256,
          fileBytes: params.buffer,
          status: 'queued',
        })
        .returning();

      if (!insertedVer) {
        throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
      }

      await tx.insert(jobs).values({
        userId: params.userId,
        versionId: insertedVer.id,
        status: 'queued',
      });

      await tx
        .update(documents)
        .set({ updatedAt: new Date() })
        .where(and(eq(documents.id, targetDoc.id), eq(documents.userId, params.userId)));

      return {
        status: 202,
        body: {
          needsDecision: false,
          documentId: targetDoc.id,
          versionId: insertedVer.id,
          status: insertedVer.status,
        },
      };
    }

    if (userDocs.length >= MAX_DOCUMENTS_PER_USER) {
      throw new AppError(422, 'LIMIT_REACHED', ERROR_MESSAGES.LIMIT_REACHED);
    }

    const { title, titleKey } = await resolveUniqueTitleAndKey(
      tx,
      params.userId,
      baseTitle,
      baseKey,
    );

    const [createdDoc] = await tx
      .insert(documents)
      .values({
        userId: params.userId,
        title,
        titleKey,
      })
      .returning();

    if (!createdDoc) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }

    const [createdVer] = await tx
      .insert(documentVersions)
      .values({
        userId: params.userId,
        documentId: createdDoc.id,
        versionNo: 1,
        originalName: safeName,
        mimeType,
        byteSize: params.buffer.length,
        sha256,
        fileBytes: params.buffer,
        status: 'queued',
      })
      .returning();

    if (!createdVer) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }

    await tx.insert(jobs).values({
      userId: params.userId,
      versionId: createdVer.id,
      status: 'queued',
    });

    return {
      status: 202,
      body: {
        needsDecision: false,
        documentId: createdDoc.id,
        versionId: createdVer.id,
        status: createdVer.status,
      },
    };
  });
}

export async function getDocumentVersionFile(
  userId: string,
  docId: string,
  versionId: string,
): Promise<{ mimeType: string; originalName: string; fileBytes: Buffer }> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select({
        mimeType: documentVersions.mimeType,
        originalName: documentVersions.originalName,
        fileBytes: documentVersions.fileBytes,
      })
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.id, versionId),
          eq(documentVersions.documentId, docId),
          eq(documentVersions.userId, userId),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row || !row.fileBytes) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    return {
      mimeType: row.mimeType,
      originalName: row.originalName,
      fileBytes: row.fileBytes,
    };
  });
}

export async function updateDocumentTitle(
  userId: string,
  docId: string,
  title: string,
): Promise<DocumentDetail> {
  await withUser(userId, async (tx) => {
    const updated = await tx
      .update(documents)
      .set({ title, updatedAt: new Date() })
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .returning({ id: documents.id });

    if (updated.length === 0) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }
  });

  return getDocumentDetail(userId, docId);
}

export async function retryFailedVersion(
  userId: string,
  docId: string,
  versionId: string,
): Promise<VersionSummary> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select()
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.id, versionId),
          eq(documentVersions.documentId, docId),
          eq(documentVersions.userId, userId),
        ),
      )
      .for('update');

    const version = rows[0];
    if (!version) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    if (version.status !== 'failed') {
      throw new AppError(409, 'VERSION_NOT_FAILED', ERROR_MESSAGES.VERSION_NOT_FAILED);
    }

    const [updated] = await tx
      .update(documentVersions)
      .set({
        status: 'queued',
        errorCode: null,
      })
      .where(and(eq(documentVersions.id, version.id), eq(documentVersions.userId, userId)))
      .returning();

    if (!updated) {
      throw new AppError(500, 'INTERNAL', ERROR_MESSAGES.INTERNAL);
    }

    await tx.insert(jobs).values({
      userId,
      versionId: version.id,
      status: 'queued',
    });

    return toVersionSummary(updated);
  });
}

export async function deleteDocument(userId: string, docId: string): Promise<void> {
  await withUser(userId, async (tx) => {
    const existing = await tx
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .for('update');

    if (existing.length === 0) {
      throw new AppError(404, 'NOT_FOUND', ERROR_MESSAGES.NOT_FOUND);
    }

    const affectedMessages = tx
      .select({ messageId: citations.messageId })
      .from(citations)
      .where(and(eq(citations.documentId, docId), eq(citations.userId, userId)));

    await tx
      .update(messages)
      .set({
        content: 'This answer used a document that has since been deleted.',
        kind: 'redacted',
        unverifiedSentences: [],
        closestPassages: [],
      })
      .where(and(eq(messages.userId, userId), inArray(messages.id, affectedMessages)));

    const passageFilter = JSON.stringify([{ documentId: docId }]);
    await tx
      .update(messages)
      .set({
        closestPassages: [],
      })
      .where(
        and(
          eq(messages.userId, userId),
          sql`${messages.closestPassages} @> ${passageFilter}::jsonb`,
        ),
      );

    await tx
      .update(citations)
      .set({
        snippet: null,
        documentTitle: null,
        pageFrom: null,
        pageTo: null,
      })
      .where(and(eq(citations.documentId, docId), eq(citations.userId, userId)));

    await tx.delete(documents).where(and(eq(documents.id, docId), eq(documents.userId, userId)));
  });
}
