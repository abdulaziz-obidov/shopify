import crypto from 'node:crypto';
import { Router } from 'express';
import {
  getAllProducts,
  getAnalytics,
  getCachedProducts,
  getRecentSessionMessages,
  query as dbQuery,
  saveChatMessage,
  upsertProducts,
} from '../db/index.js';
import { generateAssistantResponse } from '../services/ai.js';
import { fetchShopifyProducts } from '../services/shopify.js';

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

router.post('/sync-products', async (_req, res, next) => {
  try {
    const shopifyProducts = await fetchShopifyProducts();
    const products = await upsertProducts(shopifyProducts);
    res.json({
      syncedCount: shopifyProducts.length,
      products,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/products', async (_req, res, next) => {
  try {
    const products = await getAllProducts();
    res.json({ products });
  } catch (error) {
    next(error);
  }
});

router.post('/chat', async (req, res, next) => {
  try {
    const rawMessage = req.body?.message;
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!message) {
      return res.status(400).json({ error: 'message is required.' });
    }

    const sessionId =
      typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
        ? req.body.sessionId.trim()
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

router.get('/analytics', async (_req, res, next) => {
  try {
    const analytics = await getAnalytics();
    res.json(analytics);
  } catch (error) {
    next(error);
  }
});

export default router;
