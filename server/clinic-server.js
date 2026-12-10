import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

const SESSION_COOKIE = 'amh_clinic_session';
const SESSION_SECONDS = 12 * 60 * 60;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 15 * 60;

function readEnv(name, envObj) {
  const raw = envObj && Object.prototype.hasOwnProperty.call(envObj, name)
    ? envObj[name]
    : process.env?.[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

function requiredEnv(name, envObj) {
  const value = readEnv(name, envObj);
  if (!value) throw new Error(`Missing server environment variable: ${name}`);
  return value;
}

export function getServerConfig(envObj) {
  const db = envObj?.DB;
  if (!db) {
    throw new Error("Missing D1 database binding 'DB'.");
  }
  return { db };
}

export function getAuthConfig(envObj) {
  const config = getServerConfig(envObj);
  const sessionSecret = requiredEnv('CLINIC_SESSION_SECRET', envObj);
  const pinHash = requiredEnv('CLINIC_PIN_HASH', envObj);
  if (Buffer.byteLength(sessionSecret) < 32) {
    throw new Error('CLINIC_SESSION_SECRET must be at least 32 bytes.');
  }
  return { ...config, sessionSecret, pinHash };
}

function signature(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyPin(pin, encodedHash) {
  const [algorithm, salt, expected] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected || !/^\d{8}$/.test(pin)) return false;
  const expectedBytes = Buffer.from(expected, 'base64url');
  if (expectedBytes.length !== 64) return false;
  const actual = scryptSync(pin, Buffer.from(salt, 'base64url'), 64);
  return timingSafeEqual(actual, expectedBytes);
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => {
        const index = part.indexOf('=');
        if (index < 0) return ['', ''];
        return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
      })
      .filter(([key]) => key)
  );
}

export function createSession(secret) {
  const payload = Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })).toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}

function getCookieHeader(req) {
  if (!req?.headers) return '';
  if (typeof req.headers.get === 'function') {
    return req.headers.get('cookie') || '';
  }
  return req.headers.cookie || '';
}

function getHeaderValue(req, name) {
  if (!req?.headers) return '';
  if (typeof req.headers.get === 'function') {
    return req.headers.get(name) || '';
  }
  return req.headers[name.toLowerCase()] || req.headers[name] || '';
}

export function hasValidSession(req, secret) {
  const token = parseCookies(getCookieHeader(req))[SESSION_COOKIE];
  if (!token) return false;
  const [payload, suppliedSignature] = token.split('.');
  if (!payload || !suppliedSignature || !safeEqual(signature(payload, secret), suppliedSignature)) {
    return false;
  }
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isInteger(value.exp) && value.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

export function ipHash(req, secret) {
  const realIp = getHeaderValue(req, 'x-real-ip');
  const forwarded = getHeaderValue(req, 'x-forwarded-for');
  const address = (typeof realIp === 'string' ? realIp : '').trim()
    || (typeof forwarded === 'string' ? forwarded.split(',')[0] : '').trim()
    || req?.socket?.remoteAddress
    || '';
  if (!address) throw new Error('Could not determine request address for login rate limiting.');
  return createHmac('sha256', secret).update(address).digest('hex');
}

export async function checkLoginLimit(config, hashedIp) {
  const now = Math.floor(Date.now() / 1000);
  const row = await config.db
    .prepare(
      `SELECT failed_count, window_started_at, locked_until
       FROM clinic_login_attempts
       WHERE ip_hash = ?`
    )
    .bind(hashedIp)
    .first();

  if (!row) {
    return { allowed: true, retry_after_seconds: 0 };
  }

  if (row.locked_until > now) {
    return {
      allowed: false,
      retry_after_seconds: row.locked_until - now
    };
  }

  if (now - row.window_started_at > LOGIN_WINDOW_SECONDS) {
    return { allowed: true, retry_after_seconds: 0 };
  }

  return { allowed: true, retry_after_seconds: 0 };
}

export async function recordLoginAttempt(config, hashedIp, success) {
  const now = Math.floor(Date.now() / 1000);

  if (success) {
    await config.db
      .prepare(
        `INSERT INTO clinic_login_attempts (ip_hash, failed_count, window_started_at, locked_until, last_success_at)
         VALUES (?, 0, ?, 0, ?)
         ON CONFLICT(ip_hash) DO UPDATE SET
           failed_count = 0,
           window_started_at = excluded.window_started_at,
           locked_until = 0,
           last_success_at = excluded.last_success_at`
      )
      .bind(hashedIp, now, now)
      .run();
    return;
  }

  const existing = await config.db
    .prepare(
      `SELECT failed_count, window_started_at, locked_until
       FROM clinic_login_attempts
       WHERE ip_hash = ?`
    )
    .bind(hashedIp)
    .first();

  let failedCount = 1;
  let windowStartedAt = now;

  if (existing && now - existing.window_started_at <= LOGIN_WINDOW_SECONDS) {
    failedCount = (existing.failed_count || 0) + 1;
    windowStartedAt = existing.window_started_at;
  }

  const lockedUntil = failedCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_SECONDS : 0;

  await config.db
    .prepare(
      `INSERT INTO clinic_login_attempts (ip_hash, failed_count, window_started_at, locked_until, last_success_at)
       VALUES (?, ?, ?, ?, NULL)
       ON CONFLICT(ip_hash) DO UPDATE SET
         failed_count = excluded.failed_count,
         window_started_at = excluded.window_started_at,
         locked_until = excluded.locked_until`
    )
    .bind(hashedIp, failedCount, windowStartedAt, lockedUntil)
    .run();
}

export function sendJson(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(value));
}

export function getRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const raw = typeof req.body === 'string' ? req.body : '';
  return raw ? JSON.parse(raw) : {};
}