import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

/**
 * Sets iframe-safe HTTP security headers (compatible with AI Studio preview environment).
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=*, microphone=*, camera=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://res.cloudinary.com https://unpkg.com",
      "media-src 'self' data: blob:",
      "connect-src 'self' ws: wss: https://*.tile.openstreetmap.org",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  );
  next();
}

function containsProhibitedMongoKeys(obj: unknown): string | null {
  if (!obj || typeof obj !== 'object') return null;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = containsProhibitedMongoKeys(item);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
      return key;
    }
    const nested = containsProhibitedMongoKeys(val);
    if (nested) return nested;
  }
  return null;
}

function sanitizeStringValue(val: string): string {
  return val
    .replace(/\0/g, '')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\s*\/?\s*(script|iframe|object|embed)\b[^>]*>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '');
}

function deepSanitizeValue(input: unknown, keyName = ''): unknown {
  if (typeof input === 'string') {
    if (keyName === 'imageBase64' || keyName === 'audioBase64') {
      return input.replace(/\0/g, '').trim();
    }
    return sanitizeStringValue(input);
  }
  if (Array.isArray(input)) {
    return input.map((item) => deepSanitizeValue(item, keyName));
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__') continue;
      clean[key] = deepSanitizeValue(val, key);
    }
    return clean;
  }
  return input;
}

/**
 * Blocks NoSQL operator injection ($gt, $ne, $where, dotted keys) and sanitizes XSS payloads.
 */
export function sanitizeRequestInputs(req: Request, res: Response, next: NextFunction): void {
  const bodyHit = containsProhibitedMongoKeys(req.body);
  const queryHit = containsProhibitedMongoKeys(req.query);
  if (bodyHit || queryHit) {
    res.status(400).json({
      error: `Security policy rejected prohibited query/payload key: "${bodyHit || queryHit}".`,
    });
    return;
  }

  if (req.body && typeof req.body === 'object') {
    req.body = deepSanitizeValue(req.body);
  }
  next();
}

interface RateBucket {
  timestamps: number[];
}

/**
 * Sliding-window IP rate limiter for brute-force & spam protection.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
      req.socket.remoteAddress ||
      'unknown';

    const bucket = buckets.get(clientIp) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < options.windowMs);

    if (bucket.timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.ceil(options.windowMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(clientIp, bucket);
    next();
  };
}

/**
 * Verifies actual binary magic bytes for JPEG, PNG, and WebP images.
 */
export function verifyImageMagicBytes(buffer: Buffer): {
  valid: boolean;
  detectedMime?: 'image/jpeg' | 'image/png' | 'image/webp';
} {
  if (!buffer || buffer.length < 12) {
    return { valid: false };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, detectedMime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, detectedMime: 'image/png' };
  }

  // WebP: "RIFF" [4 bytes] "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, detectedMime: 'image/webp' };
  }

  return { valid: false };
}

/**
 * Enforces strong password policy for new accounts.
 */
export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter.';
  }
  if (!/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return 'Password must contain at least one number or special character.';
  }
  return null;
}

/**
 * Timing-safe verification of ADMIN_REGISTRATION_CODE only when explicitly configured on server.
 */
export function verifyAdminRegistrationCode(provided?: string): boolean {
  const configured = process.env.ADMIN_REGISTRATION_CODE;
  if (!configured || configured.trim().length < 8 || !provided) {
    return false;
  }
  const a = Buffer.from(configured.trim(), 'utf-8');
  const b = Buffer.from(String(provided).trim(), 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
