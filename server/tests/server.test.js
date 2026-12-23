import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { afterEach, describe, it } from 'node:test';
import {
  buildCorsOriginChecker,
  isAdminAuthEnabled,
  requireAdminAuth,
} from '../middleware/auth.js';
import { MAX_CHAT_MESSAGE_LENGTH, validateChatMessage } from '../routes/api.js';
import {
  extractNumericVariantId,
  normalizeGraphQLProduct,
  normalizeRestWebhookProduct,
  normalizeShopDomain,
  verifyShopifyWebhookHmac,
} from '../services/shopify.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('Shopify helpers', () => {
  it('extractNumericVariantId parses GraphQL GIDs cleanly', () => {
    assert.equal(
      extractNumericVariantId('gid://shopify/ProductVariant/46672168714306'),
      '46672168714306'
    );
    assert.equal(extractNumericVariantId('12345'), '12345');
    assert.equal(extractNumericVariantId(null), null);
    assert.equal(extractNumericVariantId(''), null);
  });

  it('normalizeShopDomain strips protocol and trailing slashes', () => {
    assert.equal(
      normalizeShopDomain('https://aura-ai-demo-store.myshopify.com/'),
      'aura-ai-demo-store.myshopify.com'
    );
    assert.equal(
      normalizeShopDomain('  http://test.myshopify.com///  '),
      'test.myshopify.com'
    );
  });

  it('normalizeGraphQLProduct picks first in-stock variant and sums stock', () => {
    const product = normalizeGraphQLProduct({
      id: 'gid://shopify/Product/100',
      title: 'Alpine Jacket',
      handle: 'alpine-jacket',
      description: 'Warm shell jacket',
      featuredImage: { url: 'https://cdn.shopify.com/jacket.jpg' },
      variants: {
        nodes: [
          {
            id: 'gid://shopify/ProductVariant/1',
            title: 'Small',
            price: '120.00',
            inventoryQuantity: 0,
          },
          {
            id: 'gid://shopify/ProductVariant/2',
            title: 'Medium',
            price: '125.00',
            inventoryQuantity: 4,
          },
          {
            id: 'gid://shopify/ProductVariant/3',
            title: 'Large',
            price: '130.00',
            inventoryQuantity: 6,
          },
        ],
      },
    });

    assert.equal(product.shopify_id, 'gid://shopify/Product/100');
    assert.equal(product.numeric_variant_id, '2');
    assert.equal(product.price, 125);
    assert.equal(product.inventory_quantity, 10);
    assert.equal(product.variants.length, 3);
    assert.equal(product.variants[0].numeric_id, '1');
  });

  it('normalizeRestWebhookProduct converts REST webhook payload', () => {
    const product = normalizeRestWebhookProduct({
      id: 777,
      title: 'Ski Goggles',
      handle: 'ski-goggles',
      body_html: '<p>Anti-fog <strong>lens</strong></p>',
      image: { src: 'https://cdn.shopify.com/goggles.jpg' },
      variants: [
        { id: 901, title: 'Black', price: '89.50', inventory_quantity: 3 },
      ],
    });

    assert.equal(product.shopify_id, 'gid://shopify/Product/777');
    assert.equal(product.description, 'Anti-fog lens');
    assert.equal(product.numeric_variant_id, '901');
    assert.equal(product.price, 89.5);
    assert.equal(product.inventory_quantity, 3);
    assert.equal(product.variants[0].id, 'gid://shopify/ProductVariant/901');
  });

  it('verifyShopifyWebhookHmac validates authentic signatures and rejects tampering', () => {
    const secret = 'shpss_test_secret';
    const rawBody = Buffer.from(JSON.stringify({ id: 123, title: 'Test' }));
    const validHmac = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('base64');

    assert.equal(verifyShopifyWebhookHmac(rawBody, validHmac, secret), true);
    assert.equal(
      verifyShopifyWebhookHmac(Buffer.from('{"id":999}'), validHmac, secret),
      false
    );
    assert.equal(verifyShopifyWebhookHmac(rawBody, '', secret), false);
  });
});

describe('Security middleware & validation', () => {
  const originalKey = process.env.ADMIN_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = originalKey;
    }
  });

  it('requireAdminAuth passes through when ADMIN_API_KEY is unset', () => {
    delete process.env.ADMIN_API_KEY;
    assert.equal(isAdminAuthEnabled(), false);
    let called = false;
    requireAdminAuth({ headers: {} }, createMockRes(), () => {
      called = true;
    });
    assert.equal(called, true);
  });

  it('requireAdminAuth enforces x-admin-key and Bearer tokens when set', () => {
    process.env.ADMIN_API_KEY = 'super-secret-admin-key';
    assert.equal(isAdminAuthEnabled(), true);

    const resUnauthorized = createMockRes();
    let blockedNext = false;
    requireAdminAuth({ headers: {} }, resUnauthorized, () => {
      blockedNext = true;
    });
    assert.equal(blockedNext, false);
    assert.equal(resUnauthorized.statusCode, 401);

    let headerNext = false;
    requireAdminAuth(
      { headers: { 'x-admin-key': 'super-secret-admin-key' } },
      createMockRes(),
      () => {
        headerNext = true;
      }
    );
    assert.equal(headerNext, true);

    let bearerNext = false;
    requireAdminAuth(
      { headers: { authorization: 'Bearer super-secret-admin-key' } },
      createMockRes(),
      () => {
        bearerNext = true;
      }
    );
    assert.equal(bearerNext, true);
  });

  it('buildCorsOriginChecker respects ALLOWED_ORIGINS', () => {
    assert.equal(buildCorsOriginChecker(''), true);

    const checker = buildCorsOriginChecker(
      'https://aura-ai-demo-store.myshopify.com/, https://shopify-v6zm.onrender.com'
    );

    checker('https://aura-ai-demo-store.myshopify.com', (err, allowed) => {
      assert.equal(err, null);
      assert.equal(allowed, true);
    });

    checker(undefined, (err, allowed) => {
      assert.equal(err, null);
      assert.equal(allowed, true);
    });

    checker('https://evil.example.com', (err, allowed) => {
      assert.ok(err instanceof Error);
      assert.equal(err.status, 403);
      assert.equal(allowed, false);
    });
  });

  it('validateChatMessage enforces non-empty and max length', () => {
    assert.equal(validateChatMessage('   ').valid, false);
    assert.equal(validateChatMessage(null).valid, false);
    assert.deepEqual(validateChatMessage('  Show snowboards  '), {
      valid: true,
      message: 'Show snowboards',
    });
    const tooLong = 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1);
    const result = validateChatMessage(tooLong);
    assert.equal(result.valid, false);
    assert.equal(result.status, 400);
  });
});
