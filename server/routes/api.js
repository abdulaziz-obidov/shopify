import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getAllProducts,
  getAnalytics,
  getCachedProducts,
  getRecentSessionMessages,
  query as dbQuery,
  saveChatMessage,
  upsertProducts,
} from '../db/index.js';
import { isAdminAuthEnabled, requireAdminAuth } from '../middleware/auth.js';
import { generateAssistantResponse } from '../services/ai.js';
import { fetchShopifyProducts } from '../services/shopify.js';

export const MAX_CHAT_MESSAGE_LENGTH = 500;

/**
 * Validate and trim an incoming chat message.
 */
export function validateChatMessage(rawMessage) {
  const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (!message) {
    return { valid: false, status: 400, error: 'message is required.' };
  }
  if (message.length > MAX_CHAT_MESSAGE_LENGTH) {
    return {
      valid: false,
      status: 400,
      error: `message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, message };
}

const chatRateLimiter = rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.CHAT_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many chat requests. Please wait a moment and try again.',
  },
});

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    await dbQuery('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      error: error.message,
    });
  }
});

router.get('/auth-status', (_req, res) => {
  res.json({ protected: isAdminAuthEnabled() });
});

router.post('/sync-products', requireAdminAuth, async (_req, res, next) => {
  try {
    const shopifyProducts = await fetchShopifyProducts();
    const { products, deletedCount } = await upsertProducts(shopifyProducts);
    res.json({
      syncedCount: shopifyProducts.length,
      deletedCount,
      products,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/products', requireAdminAuth, async (_req, res, next) => {
  try {
    const products = await getAllProducts();
    res.json({ products });
  } catch (error) {
    next(error);
  }
});

router.post('/chat', chatRateLimiter, async (req, res, next) => {
  try {
    const validation = validateChatMessage(req.body?.message);
    if (!validation.valid) {
      return res.status(validation.status).json({ error: validation.error });
    }
    const { message } = validation;

    const sessionId =
      typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
        ? req.body.sessionId.trim().slice(0, 128)
        : crypto.randomUUID();

    // Load cached catalog and prior history before saving the current turn so it isn't duplicated in history.
    const [allProducts, history] = await Promise.all([
      getCachedProducts(),
      getRecentSessionMessages(sessionId, 8),
    ]);

    const [, { reply, recommendedProductIds }] = await Promise.all([
      saveChatMessage({
        sessionId,
        role: 'user',
        content: message,
        recommendedProductIds: [],
      }),
      generateAssistantResponse({
        message,
        products: allProducts,
        history,
      }),
    ]);

    const productsById = new Map(allProducts.map((p) => [p.shopify_id, p]));
    const recommendedProducts = recommendedProductIds
      .map((id) => productsById.get(id))
      .filter(Boolean);

    await saveChatMessage({
      sessionId,
      role: 'assistant',
      content: reply,
      recommendedProductIds,
    });

    return res.json({
      sessionId,
      reply,
      products: recommendedProducts,
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/analytics', requireAdminAuth, async (_req, res, next) => {
  try {
    const analytics = await getAnalytics();
    res.json(analytics);
  } catch (error) {
    next(error);
  }
});

export default router;
