import { Router } from 'express';
import {
  deleteProductByShopifyId,
  upsertSingleProduct,
} from '../db/index.js';
import {
  isSellableProduct,
  normalizeRestWebhookProduct,
  verifyShopifyWebhookHmac,
} from '../services/shopify.js';
import { syncCatalog } from '../services/sync.js';

const router = Router();

function verifyWebhookMiddleware(req, res, next) {
  const secret =
    process.env.SHOPIFY_WEBHOOK_SECRET?.trim() ||
    process.env.SHOPIFY_CLIENT_SECRET?.trim();

  if (!secret) {
    return res.status(503).json({
      error: 'Webhook secret is not configured on the server.',
    });
  }

  const hmacHeader = req.get('X-Shopify-Hmac-Sha256');
  const isValid = verifyShopifyWebhookHmac(req.rawBody, hmacHeader, secret);
  if (!isValid) {
    return res.status(401).json({
      error: 'Invalid Shopify webhook HMAC signature.',
    });
  }

  return next();
}

router.use(verifyWebhookMiddleware);

router.post('/products-update', async (req, res, next) => {
  try {
    const normalized = normalizeRestWebhookProduct(req.body);
    if (!isSellableProduct(normalized)) {
      const deleted = await deleteProductByShopifyId(normalized.shopify_id);
      return res
        .status(200)
        .json({ ok: true, deleted, shopify_id: normalized.shopify_id });
    }
    await upsertSingleProduct(normalized);
    return res.status(200).json({ ok: true, shopify_id: normalized.shopify_id });
  } catch (error) {
    return next(error);
  }
});

router.post('/products-delete', async (req, res, next) => {
  try {
    const id = req.body?.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing product id.' });
    }
    const shopifyId = `gid://shopify/Product/${id}`;
    const deleted = await deleteProductByShopifyId(shopifyId);
    return res.status(200).json({ ok: true, deleted, shopify_id: shopifyId });
  } catch (error) {
    return next(error);
  }
});

router.post('/inventory-update', (_req, res) => {
  // Respond immediately so Shopify doesn't retry while GraphQL refreshes inventory levels.
  res.status(200).json({ ok: true, queued: true });
  syncCatalog().catch((err) => {
    console.error('[Webhook inventory-update sync failed]', err.message);
  });
});

export default router;
