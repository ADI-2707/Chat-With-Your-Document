import {
  ERROR_MESSAGES,
  ListDocumentsQuerySchema,
  UpdateDocumentTitleSchema,
  UploadModeSchema,
  type UpdateDocumentTitleSchema as _UpdateSchema,
} from '@lens/shared';
import { Router } from 'express';
import { z } from 'zod';
import { getAuthUser, requireAuth } from '../auth/requireAuth.js';
import { AppError } from '../http/errors.js';
import { uploadLimiter } from '../http/rateLimits.js';
import { parseQuery, parseUuidParam, validateBody } from '../http/validate.js';
import {
  deleteDocument,
  getDocumentDetail,
  getDocumentVersionFile,
  listDocuments,
  listDocumentsPage,
  retryFailedVersion,
  updateDocumentTitle,
  uploadDocument,
} from './service.js';
import { uploadSingleFile } from './upload.js';

const UploadFieldsSchema = z.object({
  mode: UploadModeSchema.default('auto'),
  documentId: z.string().uuid().optional(),
});

function toSafeHeaderFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_');
}

export function createDocumentsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const user = getAuthUser(req);
    const docs = await listDocuments(user.id);
    res.status(200).json(docs);
  });

  router.get('/page', async (req, res) => {
    const user = getAuthUser(req);
    const query = parseQuery(ListDocumentsQuerySchema, req.query);
    const page = await listDocumentsPage(user.id, query);
    res.status(200).json(page);
  });

  router.post('/', uploadLimiter, uploadSingleFile, async (req, res) => {
    const user = getAuthUser(req);
    if (!req.file) {
      throw new AppError(400, 'VALIDATION', 'A file upload is required.');
    }

    const parsedFields = UploadFieldsSchema.safeParse(req.body ?? {});
    if (!parsedFields.success) {
      throw parsedFields.error;
    }

    const result = await uploadDocument({
      userId: user.id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mode: parsedFields.data.mode,
      documentId: parsedFields.data.documentId,
    });

    res.status(result.status).json(result.body);
  });

  router.get('/:id', async (req, res) => {
    const user = getAuthUser(req);
    const docId = parseUuidParam(req.params.id);
    const detail = await getDocumentDetail(user.id, docId);
    res.status(200).json(detail);
  });

  router.get('/:id/versions/:vid/file', async (req, res) => {
    const user = getAuthUser(req);
    const docId = parseUuidParam(req.params.id);
    const versionId = parseUuidParam(req.params.vid);
    const file = await getDocumentVersionFile(user.id, docId, versionId);

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${toSafeHeaderFilename(file.originalName)}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.status(200).send(file.fileBytes);
  });

  router.patch('/:id', validateBody(UpdateDocumentTitleSchema), async (req, res) => {
    const user = getAuthUser(req);
    const docId = parseUuidParam(req.params.id);
    const body = req.body as z.infer<typeof UpdateDocumentTitleSchema>;
    if (!body.title) {
      throw new AppError(400, 'VALIDATION', ERROR_MESSAGES.VALIDATION);
    }
    const detail = await updateDocumentTitle(user.id, docId, body.title);
    res.status(200).json(detail);
  });

  router.post('/:id/versions/:vid/retry', async (req, res) => {
    const user = getAuthUser(req);
    const docId = parseUuidParam(req.params.id);
    const versionId = parseUuidParam(req.params.vid);
    const version = await retryFailedVersion(user.id, docId, versionId);
    res.status(202).json(version);
  });

  router.delete('/:id', async (req, res) => {
    const user = getAuthUser(req);
    const docId = parseUuidParam(req.params.id);
    await deleteDocument(user.id, docId);
    res.status(204).end();
  });

  return router;
}
