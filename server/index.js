import 'dotenv/config';
import app from './app.js';
import { initDb, pool } from './db/index.js';
import { isAdminAuthEnabled, isAdminKeyConfigured } from './middleware/auth.js';
import { startAutoSync } from './services/sync.js';

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 4000;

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
