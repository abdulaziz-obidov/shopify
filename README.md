# Aura AI — Shopify AI Shopping Assistant

A full-stack Shopify AI Shopping Assistant built with **Node.js**, **Express**, **PostgreSQL**, **React (Vite)**, **Google Gemini (`@google/genai` / `gemini-2.5-flash`)**, and a zero-conflict **Shadow DOM** storefront chat widget.

---

## Architecture

```text
aura-ai-assistant/
├── server/
│   ├── index.js              # Express entrypoint, CORS, static /widget.js, startup DB init
│   ├── db/
│   │   ├── schema.sql        # PostgreSQL schema (products, chat_messages)
│   │   └── index.js          # pg Pool, auto-migration, product & chat queries
│   ├── services/
│   │   ├── shopify.js        # Shopify Client Credentials Grant + 2026-10 GraphQL sync
│   │   └── ai.js             # @google/genai (gemini-2.5-flash) structured JSON engine
│   ├── routes/
│   │   └── api.js            # /api/sync-products, /api/products, /api/chat, /api/analytics
│   └── public/
│       └── widget.js         # Self-contained Shadow DOM storefront widget (/cart/add.js)
└── dashboard/
    └── src/                  # React + Vite Merchant Admin Dashboard & Live Simulator
```

---

## Prerequisites

- **Node.js** `>= 22.12`
- **PostgreSQL** `14+` running locally or hosted (e.g. Neon / Supabase / Railway)
- **Shopify Custom App** credentials (`SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`) with `read_products` and `read_inventory` scopes
- **Google Gemini API Key** (`GEMINI_API_KEY`)

---

## Quick Start

### 1. Create the PostgreSQL database

```bash
createdb aura_ai
```

Tables (`products` and `chat_messages`) are created automatically when the backend starts.

### 2. Configure & start the Backend (`/server`)

```bash
cd server
cp .env.example .env
# Edit .env and fill in DATABASE_URL, SHOPIFY_SHOP_DOMAIN, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, GEMINI_API_KEY

npm install
npm run dev
```

The API server runs at `http://localhost:4000` and serves the widget at `http://localhost:4000/widget.js`.

### 3. Configure & start the Merchant Dashboard (`/dashboard`)

```bash
cd dashboard
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in your browser, click **Sync Shopify Products**, and test conversations in the **Live Widget Simulator**.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifies backend and PostgreSQL connectivity |
| `POST` | `/api/sync-products` | Fetches products from Shopify Admin GraphQL (`2026-10`) and upserts into PostgreSQL |
| `GET` | `/api/products` | Lists synced products from PostgreSQL |
| `POST` | `/api/chat` | Accepts `{ sessionId, message }`, queries Gemini `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`), saves messages, returns `{ sessionId, reply, products }` |
| `GET` | `/api/analytics` | Returns `{ totalProducts, totalSessions, totalMessages, recentMessages }` |
| `GET` | `/widget.js` | Serves the embeddable Shadow DOM storefront widget |

---

## Production Deployment (Railway / Docker)

The repository includes a multi-stage `Dockerfile` and `railway.json` so a single HTTPS deployment serves:
- `/` — Merchant Admin Dashboard
- `/widget.js` — Embeddable Storefront Widget (with `Cross-Origin-Resource-Policy: cross-origin`)
- `/api/*` — Express API connected to Supabase Cloud PostgreSQL

Set these environment variables on your Railway service:
- `DATABASE_URL`
- `DATABASE_SSL=true`
- `SHOPIFY_SHOP_DOMAIN`
- `SHOPIFY_CLIENT_ID`
- `SHOPIFY_CLIENT_SECRET`
- `GEMINI_API_KEY`

---

## Embedding in Shopify (`theme.liquid`)

1. Deploy the project over HTTPS (e.g., Railway `https://your-app.up.railway.app`).
2. In Shopify Admin go to **Online Store → Themes → Edit code → `layout/theme.liquid`**.
3. Paste before `</body>`:

```html
<script src="https://your-app.up.railway.app/widget.js" data-api-url="https://your-app.up.railway.app" defer="defer"></script>
```

Each recommended product card's **Add to Cart** button extracts the `numeric_variant_id` synced from Shopify GraphQL and calls Shopify's native Ajax Cart API (`POST /cart/add.js`).
