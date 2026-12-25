import crypto from 'node:crypto';

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

export function isAdminKeyConfigured() {
  return Boolean(process.env.ADMIN_API_KEY?.trim());
}

/**
 * Admin endpoints expose customer conversations, so they are protected by default, even when
 * ADMIN_API_KEY is missing. Only an explicit ADMIN_AUTH_DISABLED=true (local development)
 * opens them, and a configured key always wins over that flag.
 */
export function isAdminAuthEnabled() {
  return isAdminKeyConfigured() || process.env.ADMIN_AUTH_DISABLED?.trim() !== 'true';
}

/**
 * Constant-time comparison against process.env.ADMIN_API_KEY using SHA-256 digests.
 */
export function isValidAdminKey(provided) {
  const expected = process.env.ADMIN_API_KEY?.trim();
  if (!expected || typeof provided !== 'string' || !provided.trim()) {
    return false;
  }
  return crypto.timingSafeEqual(sha256(provided.trim()), sha256(expected));
}

function extractAdminKeyFromRequest(req) {
  const headerKey = req.headers?.['x-admin-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

/**
 * Express middleware protecting merchant admin endpoints. Rejects every request when
 * ADMIN_API_KEY is unset, unless ADMIN_AUTH_DISABLED=true.
 */
export function requireAdminAuth(req, res, next) {
  if (!isAdminAuthEnabled()) {
    return next();
  }

  const provided = extractAdminKeyFromRequest(req);
  if (!isValidAdminKey(provided)) {
    return res.status(401).json({
      error: 'Unauthorized: valid admin API key required.',
    });
  }

  return next();
}

/**
 * Build a CORS origin setting from a comma-separated ALLOWED_ORIGINS env value.
 * Returns `true` (allow all) when empty for local/demo compatibility.
 */
export function buildCorsOriginChecker(allowedOriginsEnv = '') {
  const entries = String(allowedOriginsEnv || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (entries.length === 0) {
    return true;
  }

  const allowedSet = new Set(entries);
  return (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }
    const normalized = String(origin).trim().replace(/\/+$/, '');
    if (allowedSet.has(normalized)) {
      return callback(null, true);
    }
    const err = new Error(`Origin not allowed by CORS: ${origin}`);
    err.status = 403;
    return callback(err, false);
  };
}
