import {
  ConversationDetailQuerySchema,
  ERROR_MESSAGES,
  ListConversationsQuerySchema,
  ListMessagesQuerySchema,
  SendMessageSchema,
  type SendMessageInput,
} from '@lens/shared';
import { Router } from 'express';
import { getAuthUser, requireAuth } from '../auth/requireAuth.js';
import { askDailyLimiter, askMinuteLimiter } from '../http/rateLimits.js';
import { parseQuery, parseUuidParam, validateBody } from '../http/validate.js';
import { logger } from '../log.js';
import {
  assertConversationExists,
  createConversation,
  deleteConversation,
  getConversationDetail,
  listConversationMessages,
  listConversations,
  runChatTurn,
} from './service.js';
import { initSse } from './sse.js';

export interface ChatRouterOptions {
  llmBaseUrlOverride?: string;
  llmApiKeyOverride?: string;
}

export function createConversationsRouter(options: ChatRouterOptions = {}): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const user = getAuthUser(req);
    const query = parseQuery(ListConversationsQuerySchema, req.query);
    const result = await listConversations(user.id, query);
    res.status(200).json(result);
  });

  router.post('/', async (req, res) => {
    const user = getAuthUser(req);
    const created = await createConversation(user.id);
    res.status(201).json(created);
  });

  router.get('/:id', async (req, res) => {
    const user = getAuthUser(req);
    const convId = parseUuidParam(req.params.id);
    const query = parseQuery(ConversationDetailQuerySchema, req.query);
    const detail = await getConversationDetail(user.id, convId, query);
    res.status(200).json(detail);
  });

  router.get('/:id/messages', async (req, res) => {
    const user = getAuthUser(req);
    const convId = parseUuidParam(req.params.id);
    const query = parseQuery(ListMessagesQuerySchema, req.query);
    const page = await listConversationMessages(user.id, convId, query);
    res.status(200).json(page);
  });

  router.delete('/:id', async (req, res) => {
    const user = getAuthUser(req);
    const convId = parseUuidParam(req.params.id);
    await deleteConversation(user.id, convId);
    res.status(204).end();
  });

  router.post(
    '/:id/messages',
    askMinuteLimiter,
    askDailyLimiter,
    validateBody(SendMessageSchema),
    async (req, res) => {
      const user = getAuthUser(req);
      const convId = parseUuidParam(req.params.id);
      const body = req.body as SendMessageInput;

      await assertConversationExists(user.id, convId);

      const sse = initSse(res);
      const abortController = new AbortController();

      req.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      try {
        await runChatTurn({
          userId: user.id,
          conversationId: convId,
          content: body.content,
          documentIds: body.documentIds,
          signal: abortController.signal,
          sendEvent: sse.send,
          llmBaseUrlOverride: options.llmBaseUrlOverride,
          llmApiKeyOverride: options.llmApiKeyOverride,
        });
      } catch (err) {
        logger.error(
          { errName: err instanceof Error ? err.name : 'UnknownError' },
          'Chat stream error',
        );
        sse.send('error', {
          code: 'INTERNAL',
          message: ERROR_MESSAGES.INTERNAL,
        });
      } finally {
        sse.close();
      }
    },
  );

  return router;
}
