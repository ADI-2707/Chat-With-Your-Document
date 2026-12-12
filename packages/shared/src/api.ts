import { z } from 'zod';
import {
  MAX_NAME_LENGTH,
  MAX_QUESTION_LENGTH,
  MAX_SCOPE_DOCUMENTS,
  MAX_TITLE_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './limits.js';

export const EmailSchema = z.string().trim().toLowerCase().email().max(254);

export const NameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH);

export const PasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const SignupInputSchema = z
  .object({
    firstName: NameSchema,
    lastName: NameSchema,
    email: EmailSchema,
    password: PasswordSchema,
  })
  .refine((val) => val.password.toLowerCase() !== val.email.toLowerCase(), {
    message: 'Password cannot be the same as your email.',
    path: ['password'],
  });

export const LoginInputSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const DeleteAccountInputSchema = z.object({
  confirmEmail: EmailSchema,
});

export const ChangePasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    newPassword: PasswordSchema,
  })
  .refine((val) => val.newPassword !== val.currentPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const AuthResponseSchema = z.object({
  user: UserSchema,
});

export const VersionStatusSchema = z.enum([
  'queued',
  'processing',
  'ready',
  'failed',
  'superseded',
]);

export const DocumentWarningSchema = z.object({
  code: z.string(),
  pages: z.array(z.number().int().positive()).optional(),
  message: z.string().optional(),
});

export const OutlineItemSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  text: z.string(),
  page: z.number().int().positive().optional(),
});

export const UploadModeSchema = z.enum(['auto', 'new_document', 'new_version']);

export const VersionSummarySchema = z.object({
  id: z.string().uuid(),
  versionNo: z.number().int().positive(),
  originalName: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  status: VersionStatusSchema,
  pageCount: z.number().int().nullable(),
  errorCode: z.string().nullable(),
  warnings: z.array(DocumentWarningSchema),
  createdAt: z.string(),
  readyAt: z.string().nullable(),
});

export const DocumentListItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  currentVersion: VersionSummarySchema.nullable(),
  processingVersion: VersionSummarySchema.nullable(),
  updatedAt: z.string(),
});

export const DocumentDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  currentVersionId: z.string().uuid().nullable(),
  outline: z.array(OutlineItemSchema),
  versions: z.array(VersionSummarySchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const UploadAcceptedSchema = z.object({
  needsDecision: z.literal(false).optional(),
  documentId: z.string().uuid(),
  versionId: z.string().uuid(),
  status: VersionStatusSchema,
});

export const UploadNeedsDecisionSchema = z.object({
  needsDecision: z.literal(true),
  candidate: z.object({
    documentId: z.string().uuid(),
    title: z.string(),
    currentVersionNo: z.number().int().positive(),
  }),
});

export const UploadResponseSchema = z.union([UploadAcceptedSchema, UploadNeedsDecisionSchema]);

export const UpdateDocumentTitleSchema = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
});

export const MessageRoleSchema = z.enum(['user', 'assistant']);

export const AnswerKindSchema = z.enum([
  'answer',
  'not_found',
  'fallback_passages',
  'error',
  'redacted',
]);

export const SummaryCoverageModeSchema = z.enum(['full', 'sampled']);

export const CachedSummaryCitationSchema = z.object({
  marker: z.number().int().positive(),
  documentId: z.string().uuid(),
  versionId: z.string().uuid(),
  chunkId: z.string().uuid().nullable(),
  documentTitle: z.string(),
  versionNo: z.number().int().positive(),
  pageFrom: z.number().int().positive().nullable(),
  pageTo: z.number().int().positive().nullable(),
  snippet: z.string(),
});

export const CitationSchema = z.object({
  id: z.string().uuid(),
  marker: z.number().int().positive(),
  documentId: z.string().uuid().nullable(),
  versionId: z.string().uuid().nullable(),
  chunkId: z.string().uuid().nullable(),
  documentTitle: z.string().nullable(),
  versionNo: z.number().int().positive().nullable(),
  pageFrom: z.number().int().positive().nullable(),
  pageTo: z.number().int().positive().nullable(),
  snippet: z.string().nullable(),
  superseded: z.boolean().optional(),
});

export const UnverifiedSentenceSchema = z.object({
  sentenceIndex: z.number().int().nonnegative(),
  text: z.string(),
  unverifiedNumbers: z.array(z.string()),
});

export const ClosestPassageSchema = z.object({
  documentId: z.string().uuid(),
  documentTitle: z.string(),
  versionId: z.string().uuid(),
  versionNo: z.number().int().positive(),
  pageFrom: z.number().int().positive().nullable(),
  pageTo: z.number().int().positive().nullable(),
  snippet: z.string(),
  score: z.number(),
});

export const MessageSchema = z.object({
  id: z.string().uuid(),
  role: MessageRoleSchema,
  kind: AnswerKindSchema.nullable(),
  content: z.string(),
  scopeDocumentIds: z.array(z.string().uuid()).nullable(),
  citations: z.array(CitationSchema),
  unverifiedSentences: z.array(UnverifiedSentenceSchema).optional(),
  closestPassages: z.array(ClosestPassageSchema).optional(),
  createdAt: z.string(),
});

export const ConversationSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CursorQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(512).optional(),
});

export const ListConversationsQuerySchema = CursorQuerySchema;

export const ListDocumentsQuerySchema = CursorQuerySchema;

export const ListMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(30),
  before: z.string().min(1).max(512).optional(),
});

export const ConversationDetailQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const PaginatedConversationsSchema = z.object({
  items: z.array(ConversationSummarySchema),
  nextCursor: z.string().nullable(),
});

export const PaginatedDocumentsSchema = z.object({
  items: z.array(DocumentListItemSchema),
  nextCursor: z.string().nullable(),
});

export const PaginatedMessagesSchema = z.object({
  items: z.array(MessageSchema),
  nextCursor: z.string().nullable(),
});

export const ConversationDetailSchema = z.object({
  conversation: ConversationSummarySchema,
  messages: z.array(MessageSchema),
  nextCursor: z.string().nullable().optional(),
});

export const SendMessageSchema = z.object({
  content: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  documentIds: z.array(z.string().uuid()).max(MAX_SCOPE_DOCUMENTS).optional(),
});

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  db: z.boolean(),
  models: z.object({
    embedderLoaded: z.boolean(),
    rerankerLoaded: z.boolean(),
  }),
});

export type SignupInput = z.infer<typeof SignupInputSchema>;
export type LoginInput = z.infer<typeof LoginInputSchema>;
export type DeleteAccountInput = z.infer<typeof DeleteAccountInputSchema>;
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;
export type UserDto = z.infer<typeof UserSchema>;
export type VersionStatus = z.infer<typeof VersionStatusSchema>;
export type DocumentWarning = z.infer<typeof DocumentWarningSchema>;
export type OutlineItem = z.infer<typeof OutlineItemSchema>;
export type UploadMode = z.infer<typeof UploadModeSchema>;
export type VersionSummary = z.infer<typeof VersionSummarySchema>;
export type DocumentListItem = z.infer<typeof DocumentListItemSchema>;
export type DocumentDetail = z.infer<typeof DocumentDetailSchema>;
export type UploadResponse = z.infer<typeof UploadResponseSchema>;
export type CitationDto = z.infer<typeof CitationSchema>;
export type UnverifiedSentence = z.infer<typeof UnverifiedSentenceSchema>;
export type ClosestPassageDto = z.infer<typeof ClosestPassageSchema>;
export type MessageDto = z.infer<typeof MessageSchema>;
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;
export type ListConversationsQuery = z.infer<typeof ListConversationsQuerySchema>;
export type ListDocumentsQuery = z.infer<typeof ListDocumentsQuerySchema>;
export type ListMessagesQuery = z.infer<typeof ListMessagesQuerySchema>;
export type PaginatedConversations = z.infer<typeof PaginatedConversationsSchema>;
export type PaginatedDocuments = z.infer<typeof PaginatedDocumentsSchema>;
export type PaginatedMessages = z.infer<typeof PaginatedMessagesSchema>;
export type ConversationDetail = z.infer<typeof ConversationDetailSchema>;
export type SendMessageInput = z.infer<typeof SendMessageSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type SummaryCoverageMode = z.infer<typeof SummaryCoverageModeSchema>;
export type CachedSummaryCitation = z.infer<typeof CachedSummaryCitationSchema>;
