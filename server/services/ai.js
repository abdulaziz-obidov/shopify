import { GoogleGenAI, Type } from '@google/genai';

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        'Helpful, concise, natural shopping assistant response tailored to the customer query.',
    },
    recommendedProductIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'List of matching shopify_id strings from the provided product catalog (maximum 4).',
    },
  },
  required: ['reply', 'recommendedProductIds'],
};

const SYSTEM_INSTRUCTION = `You are Aura AI, an expert, luxury e-commerce shopping assistant for a Shopify storefront.
Your goal is to help customers discover products, answer questions about availability and pricing, and suggest thoughtful gift or product recommendations.

Guidelines:
- Be concise, warm, and helpful (2-4 sentences when recommending products).
- ONLY recommend products that appear in the provided CATALOG, using their exact "shopify_id" values.
- Recommend at most 4 relevant products in "recommendedProductIds".
- Prioritize in-stock items (stock > 0) when customers ask what is available or ready to ship.
- Answer questions about shipping, delivery, returns, refunds, warranty, payment, discounts or store contact details ONLY from STORE POLICIES. If the answer is not there, say you don't have that information and suggest contacting the store directly. Never guess or give "standard" terms.
- Describe products only with facts from the CATALOG. Never invent materials, quality, features or suitability.
- RECENT CONVERSATION may contain earlier mistakes. If it conflicts with STORE POLICIES or the CATALOG, trust those and correct it.
- If the catalog is empty or no product matches, explain clearly and return an empty "recommendedProductIds" array.`;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY environment variable is not set. Check server/.env.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

function formatCatalog(products = []) {
  if (products.length === 0) {
    return 'CATALOG: No products are currently synced.';
  }

  const compact = products.map((product) => {
    const item = {
      shopify_id: product.shopify_id,
      title: product.title,
      price: Number(product.price ?? 0),
      stock: Number(product.inventory_quantity ?? 0),
    };
    const desc = (product.description || '').trim();
    if (desc) {
      item.description = desc.slice(0, 160);
    }
    if (Array.isArray(product.variants) && product.variants.length > 1) {
      item.variants = product.variants.map((v) => ({
        title: v.title,
        price: Number(v.price ?? 0),
        stock: Number(v.inventory_quantity ?? 0),
      }));
    }
    return item;
  });

  return `CATALOG (${compact.length} products):\n${JSON.stringify(compact)}`;
}

const MAX_STORE_POLICIES_LENGTH = 4000;

/**
 * Merchant-written policy text (STORE_POLICIES), the assistant's only source for store terms.
 */
export function formatStorePolicies(policies = process.env.STORE_POLICIES) {
  const text = String(policies || '')
    .replace(/\\n/g, '\n')
    .trim()
    .slice(0, MAX_STORE_POLICIES_LENGTH);
  return text
    ? `STORE POLICIES:\n${text}`
    : 'STORE POLICIES: None provided. You do not know any store terms.';
}

function formatHistory(history = []) {
  if (history.length === 0) {
    return 'RECENT CONVERSATION: None (new session).';
  }

  const lines = history.map((msg) => {
    const speaker = msg.role === 'user' ? 'Customer' : 'Assistant';
    return `${speaker}: ${msg.content}`;
  });
  return `RECENT CONVERSATION:\n${lines.join('\n')}`;
}

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash'];
const GEMINI_REQUEST_TIMEOUT_MS = 12_000;

function isTransientError(error) {
  const status = error?.status ?? error?.code;
  const name = error?.name || '';
  const msg = String(error?.message || '');
  return (
    status === 503 ||
    status === 429 ||
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|ETIMEDOUT|fetch failed|AbortError|TimeoutError|aborted|timed out/i.test(
      msg
    )
  );
}

function isThinkingConfigUnsupported(error) {
  const status = error?.status ?? error?.code;
  const msg = String(error?.message || '');
  return status === 400 || /INVALID_ARGUMENT|thinking/i.test(msg);
}

function getCandidateModels() {
  const primary = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  return [...new Set([primary, ...FALLBACK_MODELS])];
}

async function callModel(ai, model, prompt, useMinimalThinking) {
  const config = {
    systemInstruction: SYSTEM_INSTRUCTION,
    responseMimeType: 'application/json',
    responseSchema: RESPONSE_SCHEMA,
    temperature: 0.4,
    maxOutputTokens: 320,
    abortSignal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
    ...(useMinimalThinking ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}),
  };

  return ai.models.generateContent({
    model,
    contents: prompt,
    config,
  });
}

async function generateWithFallback(ai, prompt) {
  const models = getCandidateModels();
  let lastError;

  for (const model of models) {
    let useMinimalThinking = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await callModel(ai, model, prompt, useMinimalThinking);
      } catch (error) {
        lastError = error;
        if (useMinimalThinking && isThinkingConfigUnsupported(error)) {
          useMinimalThinking = false;
          continue;
        }
        if (!isTransientError(error)) {
          throw error;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
    }
  }

  const busyError = new Error(
    'AI assistant is temporarily busy. Please try again in a few seconds.'
  );
  busyError.status = 503;
  busyError.cause = lastError;
  throw busyError;
}

/**
 * Generate a structured JSON response from Gemini grounded in PostgreSQL catalog + history.
 */
export async function generateAssistantResponse({
  message,
  products = [],
  history = [],
}) {
  const ai = getClient();

  const prompt = [
    formatCatalog(products),
    formatStorePolicies(),
    formatHistory(history),
    `LATEST CUSTOMER MESSAGE:\n${message}`,
  ].join('\n\n');

  const response = await generateWithFallback(ai, prompt);

  const rawText = response.text?.trim() || '{}';
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = {
      reply: rawText || 'I found a few options you might like.',
      recommendedProductIds: [],
    };
  }

  const validIds = new Set(products.map((p) => p.shopify_id));
  const seen = new Set();
  const recommendedProductIds = Array.isArray(parsed.recommendedProductIds)
    ? parsed.recommendedProductIds
        .filter((id) => typeof id === 'string' && validIds.has(id))
        .filter((id) => {
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .slice(0, 4)
    : [];

  return {
    reply:
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'Here are the best matches from our catalog.',
    recommendedProductIds,
  };
}
