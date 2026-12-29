const SESSION_COOKIE = 'amh_clinic_session';
const SESSION_SECONDS = 12 * 60 * 60;

const ROOM_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

const json = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  },
});

function timingSafeEqualString(left, right) {
  const encoder = new TextEncoder();
  const a = encoder.encode(String(left ?? ''));
  const b = encoder.encode(String(right ?? ''));
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function toBase64Url(bytes) {
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i++) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  return atob(normalized);
}

async function hmacSha256Base64Url(secret, value) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return toBase64Url(sig);
}

async function signature(value, secret) {
  return await hmacSha256Base64Url(secret, value);
}

async function verifyPin(pin, encodedHash) {
  if (!encodedHash || typeof encodedHash !== 'string') return false;
  const [algorithm, salt, expected] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected || !/^\d{8}$/.test(String(pin ?? ''))) return false;

  try {
    const expectedBytes = Uint8Array.from(fromBase64Url(expected), (c) => c.charCodeAt(0));
    const saltBytes = Uint8Array.from(fromBase64Url(salt), (c) => c.charCodeAt(0));
    if (expectedBytes.length !== 64) return false;

    let scryptSync = null;
    try {
      const nodeCrypto = await import('node:crypto');
      scryptSync = nodeCrypto?.scryptSync || nodeCrypto?.default?.scryptSync || null;
    } catch {
      scryptSync = null;
    }
    if (typeof scryptSync !== 'function') return false;

    const actual = scryptSync(String(pin), saltBytes, 64);
    return timingSafeEqualString(
      new Uint8Array(actual).join(','),
      expectedBytes.join(',')
    );
  } catch {
    return false;
  }
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return ['', ''];
    return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}

async function hasValidSession(request, secret) {
  if (!secret) return false;
  const token = parseCookies(request.headers.get('cookie') || '')[SESSION_COOKIE];
  if (!token) return false;
  const [payload, suppliedSignature] = token.split('.');
  if (!payload || !suppliedSignature) return false;
  const expectedSignature = await signature(payload, secret);
  if (!timingSafeEqualString(expectedSignature, suppliedSignature)) return false;
  try {
    const value = JSON.parse(fromBase64Url(payload));
    return Number.isInteger(value.exp) && value.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function getD1Binding(env) {
  return env?.DB || env?.CLINIC_DB || env?.D1_DB || null;
}

function parseUpdatedAt(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function parsePayload(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function ensureD1Table(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS clinic_sync_state (
        room_id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
}

function getAuthConfig(env) {
  const sessionSecret = String(env?.SUPABASE_SESSION_SECRET || env?.SESSION_SECRET || '').trim();
  const pinHash = String(env?.SUPABASE_PIN_HASH || env?.PIN_HASH || '').trim();
  return { sessionSecret, pinHash };
}

async function handleAuth(request, authConfig) {
  if (request.method === 'DELETE') {
    return json({ authenticated: false }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
    });
  }
  if (request.method === 'GET') {
    return json({ authenticated: await hasValidSession(request, authConfig.sessionSecret) });
  }

  if (!authConfig.sessionSecret) {
    return json({ error: 'Missing env SESSION_SECRET' }, 500);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid request body.' }, 400);
  }
  if (!await verifyPin(body.pin, authConfig.pinHash)) {
    return json({ error: 'Invalid PIN' }, 401);
  }

  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ exp })));
  const token = `${payload}.${await signature(payload, authConfig.sessionSecret)}`;
  return json({ authenticated: true }, 200, {
    'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`,
  });
}

async function handleClinicStateGet(url, db) {
  const roomId = url.searchParams.get('roomId');
  if (!ROOM_ID_RE.test(roomId || '')) {
    return json({ error: 'Invalid room identifier.' }, 400);
  }

  const isCheckOnly = url.searchParams.get('checkOnly') === 'true';
  const clientUpdatedAt = Number(url.searchParams.get('clientUpdatedAt') || 0);

  if (!isCheckOnly && clientUpdatedAt > 0) {
    const metaRow = await db
      .prepare('SELECT updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1')
      .bind(roomId)
      .first();
    const serverUpdatedAt = parseUpdatedAt(metaRow?.updated_at);
    if (serverUpdatedAt <= clientUpdatedAt) {
      return json({
        payload: null,
        updatedAt: serverUpdatedAt,
        unchanged: true,
      });
    }
  }

  const row = await db
    .prepare(
      isCheckOnly
        ? 'SELECT updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1'
        : 'SELECT state_json, updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1'
    )
    .bind(roomId)
    .first();

  const serverUpdatedAt = parseUpdatedAt(row?.updated_at);
  return json({
    payload: isCheckOnly ? null : parsePayload(row?.state_json),
    updatedAt: serverUpdatedAt,
    unchanged: false,
  });
}

async function handleClinicStatePut(request, db) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const roomId = body.roomId;
  if (typeof roomId !== 'string' || !ROOM_ID_RE.test(roomId)) {
    return json({ error: 'Invalid room identifier.' }, 400);
  }

  const payload = body.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return json({ error: 'Invalid clinic state payload.' }, 400);
  }

  const serialized = JSON.stringify(payload);
  if (new TextEncoder().encode(serialized).length > 4_000_000) {
    return json({ error: 'Clinic state is too large to save.' }, 413);
  }

  const updatedAt = parseUpdatedAt(payload.updatedAt) || Date.now();

  const existingRow = await db
    .prepare('SELECT updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1')
    .bind(roomId)
    .first();
  const existingUpdatedAt = parseUpdatedAt(existingRow?.updated_at);

  if (existingUpdatedAt > updatedAt) {
    return json({ saved: false, reason: 'Stale data', updatedAt: existingUpdatedAt }, 200);
  }

  await db
    .prepare(
      `INSERT INTO clinic_sync_state (room_id, state_json, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(room_id) DO UPDATE SET
         state_json = excluded.state_json,
         updated_at = excluded.updated_at`
    )
    .bind(roomId, serialized, String(updatedAt))
    .run();

  return json({ saved: true, updatedAt });
}

export const onRequest = async (context) => {
  try {
    const { request, env, params } = context;
    const route = params.path?.[0];

    if (route === 'auth') {
      if (!['GET', 'POST', 'DELETE'].includes(request.method)) {
        return json({ error: 'Method not allowed' }, 405);
      }
      return await handleAuth(request, getAuthConfig(env));
    }

    if (route === 'clinic-state') {
      if (!['GET', 'PUT'].includes(request.method)) {
        return json({ error: 'Method not allowed' }, 405);
      }

      const db = getD1Binding(env);
      if (!db) {
        return json({
          error: 'Cloudflare D1 binding (DB) পাওয়া যায়নি।',
          detail: 'Pages Settings -> Functions -> Bindings-এ D1 database-কে DB নামে bind করুন।',
        }, 503);
      }

      await ensureD1Table(db);

      if (request.method === 'GET') {
        return await handleClinicStateGet(new URL(request.url), db);
      }
      return await handleClinicStatePut(request, db);
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('API handler failed:', err);
    return json({
      error: 'Internal Server Error',
      message: err instanceof Error ? err.message : String(err),
    }, 500);
  }
};