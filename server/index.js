import 'dotenv/config';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { initDb, pool } from './db/index.js';
import {
  buildCorsOriginChecker,
  isAdminAuthEnabled,
  isAdminKeyConfigured,
} from './middleware/auth.js';
import apiRouter from './routes/api.js';
import webhooksRouter from './routes/webhooks.js';
import { startAutoSync } from './services/sync.js';

dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 4000;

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

app.use('/api/webhooks/shopify', webhooksRouter);
app.use('/api', apiRouter);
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

async function start() {
  try {
    await initDb();
    console.log('PostgreSQL tables verified/initialized.');
  } catch (error) {
    console.error(
      'Failed to initialize PostgreSQL. Ensure PostgreSQL is running and DATABASE_URL is valid in server/.env.'
    );
    console.error(error.message);
    process.exit(1);
  }

  if (!isAdminAuthEnabled()) {
    console.warn('WARNING: admin endpoints are PUBLIC (ADMIN_AUTH_DISABLED=true).');
  } else if (!isAdminKeyConfigured()) {
    console.warn('ADMIN_API_KEY is not set: the dashboard stays locked until you set it.');
  }

  const stopAutoSync = startAutoSync();

  const server = app.listen(PORT, HOST, () => {
    console.log(`Aura AI Server listening on http://${HOST}:${PORT}`);
    console.log(`Storefront widget available at http://${HOST}:${PORT}/widget.js`);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    stopAutoSync();
    server.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        console.error('Error closing PostgreSQL pool:', err.message);
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
