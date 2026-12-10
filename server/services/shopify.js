const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;
const DEFAULT_TOKEN_TTL_SECONDS = 86400;

let cachedToken = null;
let tokenExpiresAt = 0;
let inFlightTokenPromise = null;

/**
 * Normalize a Shopify store domain (strips protocol and trailing slashes).
 */
export function normalizeShopDomain(domain = '') {
  return String(domain)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

/**
 * Extract numeric variant ID from a Shopify GraphQL GID.
 * Example: "gid://shopify/ProductVariant/12345" -> "12345"
 */
export function extractNumericVariantId(gid) {
  if (!gid) return null;
  const match = String(gid).trim().match(/(\d+)$/);
  return match ? match[1] : null;
}

function getShopifyConfig() {
  const shopDomain = normalizeShopDomain(process.env.SHOPIFY_SHOP_DOMAIN);
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  const apiVersion = process.env.SHOPIFY_API_VERSION?.trim() || '2026-10';

  if (!shopDomain || !clientId || !clientSecret) {
    throw new Error(
      'Missing Shopify credentials. Ensure SHOPIFY_SHOP_DOMAIN, SHOPIFY_CLIENT_ID, and SHOPIFY_CLIENT_SECRET are set.'
    );
  }

  return { shopDomain, clientId, clientSecret, apiVersion };
}

/**
 * Obtain and cache a Shopify Admin API access token via Client Credentials Grant.
 * Automatically refreshes 5 minutes before expiration and deduplicates concurrent requests.
 */
export async function getAccessToken(forceRefresh = false) {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedToken &&
    now < tokenExpiresAt - TOKEN_REFRESH_BUFFER_MS
  ) {
    return cachedToken;
  }

  if (!forceRefresh && inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  inFlightTokenPromise = (async () => {
    const { shopDomain, clientId, clientSecret } = getShopifyConfig();
    const tokenUrl = `https://${shopDomain}/admin/oauth/access_token`;

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Shopify OAuth token request failed (${response.status}): ${errorText}`
      );
    }

    const data = await response.json();
    if (!data.access_token) {
      throw new Error('Shopify OAuth response did not include an access_token.');
    }

    const expiresInSeconds = Number(data.expires_in) || DEFAULT_TOKEN_TTL_SECONDS;
    cachedToken = data.access_token;
    tokenExpiresAt = Date.now() + expiresInSeconds * 1000;
    return cachedToken;
  })();

  try {
    return await inFlightTokenPromise;
  } finally {
    inFlightTokenPromise = null;
  }
}

const PRODUCTS_QUERY = `
  query SyncProducts($cursor: String) {
    products(first: 50, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        title
        handle
        description
        featuredImage {
          url
        }
        variants(first: 1) {
          nodes {
            id
            price
            inventoryQuantity
          }
        }
      }
    }
  }
`;

async function executeGraphQL(query, variables, retried = false) {
  const { shopDomain, apiVersion } = getShopifyConfig();
  const token = await getAccessToken(retried);
  const endpoint = `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (response.status === 401 && !retried) {
    cachedToken = null;
    tokenExpiresAt = 0;
    return executeGraphQL(query, variables, true);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Shopify GraphQL request failed (${response.status}): ${errorText}`
    );
  }

  const payload = await response.json();
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    const messages = payload.errors.map((err) => err.message).join('; ');
    throw new Error(`Shopify GraphQL errors: ${messages}`);
  }

  return payload.data;
}

/**
 * Fetch all products from Shopify Admin GraphQL API (2026-10) with pagination.
 */
export async function fetchShopifyProducts() {
  const normalizedProducts = [];
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const data = await executeGraphQL(PRODUCTS_QUERY, { cursor });
    const connection = data?.products;
    const nodes = connection?.nodes ?? [];

    for (const node of nodes) {
      const primaryVariant = node.variants?.nodes?.[0] ?? null;
      normalizedProducts.push({
        shopify_id: node.id,
        title: node.title || 'Untitled Product',
        handle: node.handle || '',
        description: node.description || '',
        price: Number.parseFloat(primaryVariant?.price ?? '0') || 0,
        image_url: node.featuredImage?.url ?? null,
        numeric_variant_id: extractNumericVariantId(primaryVariant?.id),
        inventory_quantity: Number(primaryVariant?.inventoryQuantity ?? 0) || 0,
      });
    }

    hasNextPage = Boolean(connection?.pageInfo?.hasNextPage);
    cursor = connection?.pageInfo?.endCursor ?? null;
  }

  return normalizedProducts;
}
