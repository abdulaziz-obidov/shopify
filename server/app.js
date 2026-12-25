import 'dotenv/config';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { initDb } from './db/index.js';
import { buildCorsOriginChecker } from './middleware/auth.js';
import apiRouter from './routes/api.js';
import webhooksRouter from './routes/webhooks.js';

dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);

app.use(cors({ origin: buildCorsOriginChecker(process.env.ALLOWED_ORIGINS) }));
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Serve embeddable storefront assets (GET /widget.js) with cross-origin headers for Shopify HTTPS stores
app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=300');
    },
  })
);

// Lazy once-per-cold-start DB schema check for serverless environments (e.g., Vercel)
let dbInitPromise = null;
function ensureDbInitialized(_req, _res, next) {
  if (!dbInitPromise) {
    dbInitPromise = initDb().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  dbInitPromise.then(() => next(), next);
}

app.use('/api/webhooks/shopify', ensureDbInitialized, webhooksRouter);
app.use('/api', ensureDbInitialized, apiRouter);
app.use('/api', (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} /api${req.path}` });
});

// Serve built Merchant Admin Dashboard in unified production deployments
const dashboardDist = path.resolve(__dirname, '../dashboard/dist');
const dashboardIndex = path.join(dashboardDist, 'index.html');
if (fs.existsSync(dashboardIndex)) {
  app.use(express.static(dashboardDist));
  app.get('*', (_req, res) => {
    res.sendFile(dashboardIndex);
  });
}

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
  });
});

export default app;
