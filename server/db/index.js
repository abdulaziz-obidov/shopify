import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const connectionString = process.env.DATABASE_URL || '';
const useSsl =
  process.env.DATABASE_SSL === 'true' ||
  /supabase\.(co|com)|sslmode=require/i.test(connectionString);

export const pool = new Pool({
  connectionString,
  max: process.env.VERCEL ? 3 : 10,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

/**
 * Execute a parameterized PostgreSQL query.
 */
export async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Initialize database tables and indexes on server startup.
 */
export async function initDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL environment variable is not set. Check server/.env.'
    );
  }
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(schemaSql);
}

/**
 * Upsert synced Shopify products inside a transaction, delete stale products removed
 * from Shopify, and return `{ products, deletedCount }`.
 */
export async function upsertProducts(products) {
  const client = await pool.connect();
  let deletedCount = 0;

  try {
    await client.query('BEGIN');

    const sql = `
      INSERT INTO products (
        shopify_id,
        title,
        handle,
        description,
        price,
        image_url,
        numeric_variant_id,
        inventory_quantity,
        variants,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, NOW())
      ON CONFLICT (shopify_id) DO UPDATE SET
        title = EXCLUDED.title,
        handle = EXCLUDED.handle,
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        image_url = EXCLUDED.image_url,
        numeric_variant_id = EXCLUDED.numeric_variant_id,
        inventory_quantity = EXCLUDED.inventory_quantity,
        variants = EXCLUDED.variants,
        updated_at = NOW()
    `;

    for (const product of products) {
      await client.query(sql, [
        product.shopify_id,
        product.title,
        product.handle,
        product.description ?? '',
        Number.isFinite(Number(product.price)) ? Number(product.price) : 0,
        product.image_url ?? null,
        product.numeric_variant_id ?? null,
        Number.isFinite(Number(product.inventory_quantity))
          ? Number(product.inventory_quantity)
          : 0,
        JSON.stringify(Array.isArray(product.variants) ? product.variants : []),
      ]);
    }

    const shopifyIds = products.map((p) => p.shopify_id).filter(Boolean);
    const deleteResult =
      shopifyIds.length > 0
        ? await client.query(
            'DELETE FROM products WHERE NOT (shopify_id = ANY($1::text[]))',
            [shopifyIds]
          )
        : await client.query('DELETE FROM products');
    deletedCount = deleteResult.rowCount ?? 0;

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  invalidateProductsCache();
  const allProducts = await getCachedProducts();
  return { products: allProducts, deletedCount };
}

/**
 * Upsert a single product (used by Shopify products/update webhook).
 */
export async function upsertSingleProduct(product) {
  const { rows } = await pool.query(
    `INSERT INTO products (
       shopify_id,
       title,
       handle,
       description,
       price,
       image_url,
       numeric_variant_id,
       inventory_quantity,
       variants,
       updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, NOW())
     ON CONFLICT (shopify_id) DO UPDATE SET
       title = EXCLUDED.title,
       handle = EXCLUDED.handle,
       description = EXCLUDED.description,
       price = EXCLUDED.price,
       image_url = EXCLUDED.image_url,
       numeric_variant_id = EXCLUDED.numeric_variant_id,
       inventory_quantity = EXCLUDED.inventory_quantity,
       variants = EXCLUDED.variants,
       updated_at = NOW()
     RETURNING
       id,
       shopify_id,
       title,
       handle,
       description,
       price::float8 AS price,
       image_url,
       numeric_variant_id,
       inventory_quantity,
       COALESCE(variants, '[]'::jsonb) AS variants,
       updated_at`,
    [
      product.shopify_id,
      product.title,
      product.handle,
      product.description ?? '',
      Number.isFinite(Number(product.price)) ? Number(product.price) : 0,
      product.image_url ?? null,
      product.numeric_variant_id ?? null,
      Number.isFinite(Number(product.inventory_quantity))
        ? Number(product.inventory_quantity)
        : 0,
      JSON.stringify(Array.isArray(product.variants) ? product.variants : []),
    ]
  );
  invalidateProductsCache();
  return rows[0] || null;
}

/**
 * Delete a product by Shopify GID (used by Shopify products/delete webhook).
 */
export async function deleteProductByShopifyId(shopifyId) {
  const result = await pool.query(
    'DELETE FROM products WHERE shopify_id = $1',
    [shopifyId]
  );
  invalidateProductsCache();
  return (result.rowCount ?? 0) > 0;
}

const PRODUCTS_CACHE_TTL_MS = 60_000;
let productsCache = { data: null, expiresAt: 0 };

/**
 * Clear the in-memory product catalog cache.
 */
export function invalidateProductsCache() {
  productsCache = { data: null, expiresAt: 0 };
}

/**
 * Return synced products from a short-lived in-memory cache (60s TTL).
 */
export async function getCachedProducts() {
  if (productsCache.data && Date.now() < productsCache.expiresAt) {
    return productsCache.data;
  }
  const rows = await getAllProducts();
  productsCache = {
    data: rows,
    expiresAt: Date.now() + PRODUCTS_CACHE_TTL_MS,
  };
  return rows;
}

/**
 * Fetch all synced products ordered by most recently updated.
 */
export async function getAllProducts() {
  const { rows } = await pool.query(
    `SELECT
       id,
       shopify_id,
       title,
       handle,
       description,
       price::float8 AS price,
       image_url,
       numeric_variant_id,
       inventory_quantity,
       COALESCE(variants, '[]'::jsonb) AS variants,
       updated_at
     FROM products
     ORDER BY updated_at DESC, id DESC`
  );
  return rows;
}

/**
 * Fetch products matching an ordered list of Shopify product GIDs.
 */
export async function getProductsByShopifyIds(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const { rows } = await pool.query(
    `SELECT
       id,
       shopify_id,
       title,
       handle,
       description,
       price::float8 AS price,
       image_url,
       numeric_variant_id,
       inventory_quantity,
       COALESCE(variants, '[]'::jsonb) AS variants,
       updated_at
     FROM products
     WHERE shopify_id = ANY($1::text[])`,
    [ids]
  );

  const byId = new Map(rows.map((row) => [row.shopify_id, row]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Persist a chat message (user or assistant) to PostgreSQL.
 */
export async function saveChatMessage({
  sessionId,
  role,
  content,
  recommendedProductIds = [],
}) {
  const { rows } = await pool.query(
    `INSERT INTO chat_messages (
       session_id,
       role,
       content,
       recommended_product_ids
     )
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id, session_id, role, content, recommended_product_ids, created_at`,
    [sessionId, role, content, JSON.stringify(recommendedProductIds)]
  );
  return rows[0];
}

/**
 * Load the most recent messages for a session in chronological order.
 */
export async function getRecentSessionMessages(sessionId, limit = 8) {
  const { rows } = await pool.query(
    `SELECT id, session_id, role, content, recommended_product_ids, created_at
     FROM (
       SELECT id, session_id, role, content, recommended_product_ids, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2
     ) recent
     ORDER BY created_at ASC, id ASC`,
    [sessionId, limit]
  );
  return rows;
}

/**
 * Aggregate store & conversation metrics for the merchant dashboard.
 */
export async function getAnalytics() {
  const [countsResult, recentResult] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM products) AS total_products,
        (SELECT COUNT(DISTINCT session_id)::int FROM chat_messages) AS total_sessions,
        (SELECT COUNT(*)::int FROM chat_messages) AS total_messages
    `),
    pool.query(`
      SELECT id, session_id, role, content, recommended_product_ids, created_at
      FROM chat_messages
      ORDER BY created_at DESC, id DESC
      LIMIT 30
    `),
  ]);

  const counts = countsResult.rows[0] || {};
  return {
    totalProducts: counts.total_products ?? 0,
    totalSessions: counts.total_sessions ?? 0,
    totalMessages: counts.total_messages ?? 0,
    recentMessages: recentResult.rows,
  };
}
