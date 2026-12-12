import type { CachedSummaryCitation, ClosestPassageDto, UnverifiedSentence } from '@lens/shared';
import { sql } from 'drizzle-orm';
import {
  bigserial,
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

const citext = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'citext';
  },
});

const tsvector = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tsvector';
  },
});

export interface WarningRecord {
  code: string;
  pages?: number[];
  message?: string;
}

export interface OutlineRecord {
  level: 1 | 2 | 3;
  text: string;
  page?: number;
}

export const versionStatusEnum = pgEnum('version_status', [
  'queued',
  'processing',
  'ready',
  'failed',
  'superseded',
]);

export const messageRoleEnum = pgEnum('message_role', ['user', 'assistant']);

export const answerKindEnum = pgEnum('answer_kind', [
  'answer',
  'not_found',
  'fallback_passages',
  'error',
  'redacted',
]);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: citext('email').notNull().unique(),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: bytea('token_hash').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    ipHash: bytea('ip_hash'),
  },
  (table) => [
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    titleKey: text('title_key').notNull(),
    currentVersionId: uuid('current_version_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('documents_id_user_id_unique').on(table.id, table.userId),
    index('documents_user_updated_idx').on(table.userId, table.updatedAt),
    uniqueIndex('documents_user_titlekey').on(table.userId, table.titleKey),
  ],
);

export const documentVersions = pgTable(
  'document_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    documentId: uuid('document_id').notNull(),
    versionNo: integer('version_no').notNull(),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: bytea('sha256').notNull(),
    fileBytes: bytea('file_bytes'),
    pageCount: integer('page_count'),
    status: versionStatusEnum('status').notNull().default('queued'),
    errorCode: text('error_code'),
    warnings: jsonb('warnings').$type<WarningRecord[]>().notNull().default([]),
    outline: jsonb('outline').$type<OutlineRecord[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readyAt: timestamp('ready_at', { withTimezone: true }),
  },
  (table) => [
    unique('document_versions_id_user_id_unique').on(table.id, table.userId),
    unique('document_versions_doc_ver_unique').on(table.documentId, table.versionNo),
    foreignKey({
      columns: [table.documentId, table.userId],
      foreignColumns: [documents.id, documents.userId],
      name: 'document_versions_doc_user_fk',
    }).onDelete('cascade'),
  ],
);

export const chunks = pgTable(
  'chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    documentId: uuid('document_id').notNull(),
    versionId: uuid('version_id').notNull(),
    ord: integer('ord').notNull(),
    kind: text('kind').notNull(),
    headingPath: text('heading_path').notNull().default(''),
    pageFrom: integer('page_from'),
    pageTo: integer('page_to'),
    content: text('content').notNull(),
    embedText: text('embed_text').notNull(),
    tokenCount: integer('token_count').notNull(),
    embedding: vector('embedding', { dimensions: 384 }).notNull(),
    tsv: tsvector('tsv')
      .generatedAlwaysAs(sql`to_tsvector('english', embed_text)`)
      .notNull(),
  },
  (table) => [
    check('chunks_kind_check', sql`${table.kind} IN ('text', 'table')`),
    index('chunks_user_version').on(table.userId, table.versionId),
    index('chunks_tsv').using('gin', table.tsv),
    index('chunks_embedding_hnsw').using('hnsw', table.embedding.op('vector_cosine_ops')),
    foreignKey({
      columns: [table.versionId, table.userId],
      foreignColumns: [documentVersions.id, documentVersions.userId],
      name: 'chunks_version_user_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.documentId, table.userId],
      foreignColumns: [documents.id, documents.userId],
      name: 'chunks_document_user_fk',
    }).onDelete('cascade'),
  ],
);

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('New conversation'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('conversations_id_user_id_unique').on(table.id, table.userId),
    index('conversations_user_updated_idx').on(table.userId, table.updatedAt),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    conversationId: uuid('conversation_id').notNull(),
    role: messageRoleEnum('role').notNull(),
    kind: answerKindEnum('kind'),
    content: text('content').notNull(),
    scopeDocumentIds: uuid('scope_document_ids').array(),
    unverifiedSentences: jsonb('unverified_sentences')
      .$type<UnverifiedSentence[]>()
      .notNull()
      .default([]),
    closestPassages: jsonb('closest_passages').$type<ClosestPassageDto[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('messages_conversation_created_idx').on(table.conversationId, table.createdAt),
    foreignKey({
      columns: [table.conversationId, table.userId],
      foreignColumns: [conversations.id, conversations.userId],
      name: 'messages_conversation_user_fk',
    }).onDelete('cascade'),
  ],
);

export const citations = pgTable(
  'citations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    marker: integer('marker').notNull(),
    documentId: uuid('document_id'),
    versionId: uuid('version_id'),
    chunkId: uuid('chunk_id').references(() => chunks.id, { onDelete: 'set null' }),
    documentTitle: text('document_title'),
    versionNo: integer('version_no'),
    pageFrom: integer('page_from'),
    pageTo: integer('page_to'),
    snippet: text('snippet'),
  },
  (table) => [
    index('citations_message_id_idx').on(table.messageId),
    index('citations_user_document_idx').on(table.userId, table.documentId),
    foreignKey({
      columns: [table.documentId, table.userId],
      foreignColumns: [documents.id, documents.userId],
      name: 'citations_document_user_fk',
    }),
    foreignKey({
      columns: [table.versionId, table.userId],
      foreignColumns: [documentVersions.id, documentVersions.userId],
      name: 'citations_version_user_fk',
    }),
  ],
);

export const jobs = pgTable(
  'jobs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => documentVersions.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    runAfter: timestamp('run_after', { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('jobs_status_check', sql`${table.status} IN ('queued', 'running', 'done', 'failed')`),
    index('jobs_claim')
      .on(table.status, table.runAfter)
      .where(sql`${table.status} IN ('queued', 'running')`),
  ],
);

export const documentSummaries = pgTable(
  'document_summaries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    documentId: uuid('document_id').notNull(),
    versionId: uuid('version_id').notNull().unique(),
    coverageMode: text('coverage_mode').notNull(),
    chunkCount: integer('chunk_count').notNull(),
    content: text('content').notNull(),
    citationsJson: jsonb('citations_json').$type<CachedSummaryCitation[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('document_summaries_coverage_check', sql`${table.coverageMode} IN ('full', 'sampled')`),
    index('document_summaries_user_doc_idx').on(table.userId, table.documentId),
    foreignKey({
      columns: [table.versionId, table.userId],
      foreignColumns: [documentVersions.id, documentVersions.userId],
      name: 'document_summaries_version_user_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.documentId, table.userId],
      foreignColumns: [documents.id, documents.userId],
      name: 'document_summaries_document_user_fk',
    }).onDelete('cascade'),
  ],
);

export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    key: text('key').primaryKey(),
    scope: text('scope').notNull(),
    failCount: integer('fail_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastFailedAt: timestamp('last_failed_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('auth_rate_limits_expires_at_idx').on(table.expiresAt)],
);
