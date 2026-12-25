import { upsertProducts } from '../db/index.js';
import { fetchShopifyProducts, isSellableProduct } from './shopify.js';

const DEFAULT_SYNC_INTERVAL_MINUTES = 15;

let inFlightSync = null;
let queuedSync = null;

async function runSync() {
  const fetched = await fetchShopifyProducts();
  const sellable = fetched.filter((product) => isSellableProduct(product));
  const { products, deletedCount } = await upsertProducts(sellable);
  return {
    syncedCount: sellable.length,
    skippedCount: fetched.length - sellable.length,
    deletedCount,
    products,
  };
}

/**
 * Sync the sellable Shopify catalog into PostgreSQL. Syncs never overlap: calls made while
 * one is running share a single follow-up run, so changes made mid-sync are not missed.
 */
export function syncCatalog() {
  if (!inFlightSync) {
    inFlightSync = runSync().finally(() => {
      inFlightSync = null;
    });
    return inFlightSync;
  }
  if (!queuedSync) {
    queuedSync = inFlightSync
      .catch(() => {})
      .then(() => {
        queuedSync = null;
        return syncCatalog();
      });
  }
  return queuedSync;
}

/**
 * Parse SYNC_INTERVAL_MINUTES. Returns 0 when automatic sync is explicitly disabled.
 */
export function getSyncIntervalMinutes(value = process.env.SYNC_INTERVAL_MINUTES) {
  const raw = String(value ?? '').trim();
  const minutes = Number(raw);
  if (raw === '' || !Number.isFinite(minutes) || minutes < 0) {
    return DEFAULT_SYNC_INTERVAL_MINUTES;
  }
  // Keep within 1 minute .. 1 day (setInterval overflows on very large delays).
  return minutes === 0 ? 0 : Math.min(Math.max(minutes, 1), 1440);
}

/**
 * Sync once now, then on an interval. Returns a function that stops the schedule.
 */
export function startAutoSync() {
  const minutes = getSyncIntervalMinutes();
  if (minutes === 0) {
    console.log('Automatic catalog sync is disabled (SYNC_INTERVAL_MINUTES=0).');
    return () => {};
  }

  const tick = () =>
    syncCatalog()
      .then(({ syncedCount, skippedCount }) => {
        console.log(
          `[Auto sync] ${syncedCount} product(s) synced, ${skippedCount} not on sale skipped.`
        );
      })
      .catch((err) => {
        console.error('[Auto sync failed]', err.message);
      });

  tick();
  const timer = setInterval(tick, minutes * 60_000);
  return () => clearInterval(timer);
}
