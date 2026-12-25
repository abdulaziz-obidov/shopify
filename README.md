# Aura AI — Shopify AI Shopping Assistant

A full-stack Shopify AI Shopping Assistant built with **Node.js**, **Express**, **PostgreSQL**, **React (Vite)**, **Google Gemini (`@google/genai` / `gemini-3.5-flash-lite` with automatic fallback)**, and a zero-conflict **Shadow DOM** storefront chat widget.

---

## Architecture

```text
aura-ai-assistant/
├── server/
│   ├── index.js              # Express entrypoint, CORS, rawBody capture, static /widget.js & dashboard
│   ├── db/
│   │   ├── schema.sql        # PostgreSQL schema (products + variants JSONB, chat_messages)
│   │   └── index.js          # pg Pool, auto-migration, 60s catalog cache, stale product pruning
│   ├── middleware/
│   │   └── auth.js           # ADMIN_API_KEY guard (locked by default) & ALLOWED_ORIGINS CORS checker
│   ├── services/
│   │   ├── shopify.js        # Shopify Client Credentials Grant, 2026-10 multi-variant GraphQL & HMAC
│   │   ├── sync.js           # Non-overlapping catalog sync & automatic schedule
│   │   └── ai.js             # @google/genai structured JSON engine with retry & fallback models
│   ├── routes/
│   │   ├── api.js            # /api/sync-products, /api/products, /api/chat (rate-limited), /api/analytics
│   │   └── webhooks.js       # HMAC-verified /api/webhooks/shopify/* real-time sync routes
│   ├── tests/
│   │   └── server.test.js    # Automated Node test suite (node --test)
│   └── public/
│       └── widget.js         # Self-contained Shadow DOM storefront widget (variants, currency, cart badge)
└── dashboard/
    └── src/                  # React + Vite Merchant Admin Dashboard, Loom Showcase & Live Simulator
```

---

## Prerequisites

- **Node.js** `>= 22.12`
- **PostgreSQL** `14+` running locally or hosted (e.g. Supabase / Neon / Railway)
- **Shopify Custom App** credentials (`SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`) with `read_products` and `read_inventory` scopes
- **Google Gemini API Key** (`GEMINI_API_KEY`)

---

## Quick Start

### 1. Create the PostgreSQL database

```bash
createdb aura_ai
```

Tables (`products`, `chat_messages`) and columns (`variants JSONB`) are created/upgraded automatically on server startup.

### 2. Configure & start the Backend (`/server`)

```bash
cd server
cp .env.example .env
# Edit .env with DATABASE_URL, SHOPIFY_SHOP_DOMAIN, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, GEMINI_API_KEY

npm install
npm run dev
```

Run automated server unit tests:

```bash
cd server && npm test
```

### 3. Configure & start the Merchant Dashboard (`/dashboard`)

```bash
cd dashboard
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in your browser, click **Sync Shopify Products**, and test conversations in the **Live Widget Simulator**.

---

## Environment Variables (`server/.env`)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | Server port (default `4000`) |
| `DATABASE_URL` | Yes | PostgreSQL connection string (Supabase pooler supported) |
| `DATABASE_SSL` | No | Set `true` for SSL Postgres (auto-enabled for Supabase hosts) |
| `SHOPIFY_SHOP_DOMAIN` | Yes | Store domain (e.g. `your-store.myshopify.com`) |
| `SHOPIFY_CLIENT_ID` | Yes | Shopify app Client ID |
| `SHOPIFY_CLIENT_SECRET` | Yes | Shopify app Client Secret |
| `SHOPIFY_API_VERSION` | No | Admin GraphQL API version (default `2026-10`) |
| `SHOPIFY_WEBHOOK_SECRET` | No | Webhook signing secret (falls back to `SHOPIFY_CLIENT_SECRET`) |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `GEMINI_MODEL` | No | Primary model (default `gemini-3.5-flash-lite`; falls back to `gemini-3.5-flash`, `gemini-3.6-flash`) |
| `ADMIN_API_KEY` | Yes | Password for the dashboard. Protects `/api/sync-products`, `/api/products`, and `/api/analytics` (`x-admin-key` or `Bearer` token). While unset, these endpoints reject every request |
| `ADMIN_AUTH_DISABLED` | No | Local development only: `true` leaves admin endpoints open when `ADMIN_API_KEY` is empty |
| `STORE_POLICIES` | Recommended | Shipping, returns and contact text (`\n` for new lines, max 4000 chars). The assistant is told to answer store-terms questions only from this |
| `SYNC_INTERVAL_MINUTES` | No | Automatic catalog sync on startup and every N minutes (default `15`, `0` disables) |
| `ALLOWED_ORIGINS` | No | Comma-separated CORS origins (e.g. `https://store.myshopify.com,https://your-app.onrender.com`). Open when unset |
| `CHAT_RATE_LIMIT_MAX` | No | Max `/api/chat` requests per IP per minute (default `20`) |

---

## API & Webhook Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Verifies backend and PostgreSQL connectivity |
| `GET` | `/api/auth-status` | Public | Reports whether `ADMIN_API_KEY` protection is enabled |
| `POST` | `/api/sync-products` | Admin | Syncs up to 20 variants/product from Shopify GraphQL (`2026-10`). Only active products published to the online store are kept |
| `GET` | `/api/products` | Admin | Lists synced products from PostgreSQL |
| `POST` | `/api/chat` | Rate-limited | Accepts `{ sessionId, message }` (max 500 chars), queries Gemini, saves history, returns `{ sessionId, reply, products }` |
| `GET` | `/api/analytics` | Admin | Returns `{ totalProducts, totalSessions, totalMessages, recentMessages }` |
| `POST` | `/api/webhooks/shopify/products-update` | HMAC | Upserts an updated/created product in real time, or removes it when it is no longer on sale |
| `POST` | `/api/webhooks/shopify/products-delete` | HMAC | Deletes a removed Shopify product from PostgreSQL |
| `POST` | `/api/webhooks/shopify/inventory-update` | HMAC | Queues a background inventory/catalog refresh |
| `GET` | `/widget.js` | Public | Serves the embeddable Shadow DOM storefront widget |

---

## Embedding in Shopify (`theme.liquid`)

1. Deploy over HTTPS (Render / Railway via the included `Dockerfile`).
2. In Shopify Admin go to **Online Store → Themes → Edit code → `layout/theme.liquid`**.
3. Paste before `</body>`:

```html
<script
  src="https://your-app.onrender.com/widget.js"
  data-api-url="https://your-app.onrender.com"
  data-brand-name="Aura AI Concierge"
  data-accent-color="#e2c07d"
  data-currency="USD"
  defer="defer"
></script>
```

- `data-currency` is optional — when omitted, the widget automatically detects `window.Shopify.currency.active` (falling back to `USD`).
- Product cards with multiple variants automatically render an option dropdown (Size / Color) and update price, inventory, and the `/cart/add.js` variant ID dynamically.
- After adding an item, the widget updates the Shopify Dawn header cart count badge live and displays a **"View Cart →"** bar.
