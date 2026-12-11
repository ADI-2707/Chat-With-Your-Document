import { z } from 'zod';
import { AnswerKindSchema, CitationSchema, UnverifiedSentenceSchema } from './api.js';

export const SseStageSchema = z.enum(['searching', 'reading', 'writing']);

export const SseStatusEventSchema = z.object({
  stage: SseStageSchema,
});

export const SseSourceItemSchema = z.object({
  marker: z.number().int().positive(),
  documentId: z.string().uuid(),
  title: z.string(),
  versionNo: z.number().int().positive(),
  pageFrom: z.number().int().positive().nullable(),
  pageTo: z.number().int().positive().nullable(),
  snippet: z.string().optional(),
});

export const SseSourcesEventSchema = z.array(SseSourceItemSchema);

export const SseTokenEventSchema = z.object({
  t: z.string(),
});

export const SseClosestPassageSchema = z.object({
  documentId: z.string().uuid(),
  documentTitle: z.string(),
  versionId: z.string().uuid(),
  versionNo: z.number().int().positive(),
  pageFrom: z.number().int().positive().nullable(),
  pageTo: z.number().int().positive().nullable(),
  snippet: z.string(),
  score: z.number(),
});

export const SseFinalEventSchema = z.object({
  messageId: z.string().uuid(),
  kind: AnswerKindSchema,
  content: z.string(),
  citations: z.array(CitationSchema),
  unverifiedSentences: z.array(UnverifiedSentenceSchema),
  closestPassages: z.array(SseClosestPassageSchema).optional(),
  reason: z.enum(['no_documents', 'no_match', 'weak_evidence', 'uncited']).optional(),
});

export const SseErrorEventSchema = z.object({
  code: z.string(),
  message: z.string(),
});

export type SseStage = z.infer<typeof SseStageSchema>;
export type SseStatusEvent = z.infer<typeof SseStatusEventSchema>;
export type SseSourceItem = z.infer<typeof SseSourceItemSchema>;
export type SseTokenEvent = z.infer<typeof SseTokenEventSchema>;
export type SseClosestPassage = z.infer<typeof SseClosestPassageSchema>;
export type SseFinalEvent = z.infer<typeof SseFinalEventSchema>;
export type SseErrorEvent = z.infer<typeof SseErrorEventSchema>;
