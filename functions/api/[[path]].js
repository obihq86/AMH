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

// Constant-time string comparison over UTF-8 bytes (no node:crypto needed)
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

// scrypt is unavailable on a plain Cloudflare Pages runtime. We verify the stored
// hash only when the platform exposes a synchronous scrypt (nodejs_compat); otherwise
// we refuse the login cleanly instead of throwing an uncaught exception.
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

function getServerConfig(env) {
  const baseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const sessionSecret = String(env?.SUPABASE_SESSION_SECRET || '').trim();
  const pinHash = String(env?.SUPABASE_PIN_HASH || '').trim();
  return { baseUrl, serviceKey, sessionSecret, pinHash };
}

function supabaseHeaders(config, extra = {}) {
  return {
    apikey: config.serviceKey,
    Authorization: `Bearer ${config.serviceKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function fetchExistingUpdatedAt(config, roomId) {
  const query = new URLSearchParams({ select: 'updated_at', room_id: `eq.${roomId}`, limit: '1' });
  const response = await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?${query.toString()}`, {
    headers: supabaseHeaders(config),
  });
  if (!response.ok) {
    throw new Error(`Supabase read failed (${response.status}): ${await response.text()}`);
  }
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return Number(row?.updated_at) || 0;
}

async function handleAuth(request, config) {
  if (request.method === 'DELETE') {
    return json({ authenticated: false }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
    });
  }
  if (request.method === 'GET') {
    return json({ authenticated: await hasValidSession(request, config.sessionSecret) });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid request body.' }, 400);
  }
  if (!await verifyPin(body.pin, config.pinHash)) {
    return json({ error: 'Invalid PIN' }, 401);
  }

  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ exp })));
  const token = `${payload}.${await signature(payload, config.sessionSecret)}`;
  return json({ authenticated: true }, 200, {
    'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`,
  });
}

async function handleClinicStateGet(url, config) {
  const roomId = url.searchParams.get('roomId');
  if (!ROOM_ID_RE.test(roomId || '')) {
    return json({ error: 'Invalid room identifier.' }, 400);
  }
  const isCheckOnly = url.searchParams.get('checkOnly') === 'true';
  const query = new URLSearchParams({
    select: isCheckOnly ? 'updated_at' : 'payload,updated_at',
    room_id: `eq.${roomId}`,
    limit: '1',
  });

  const response = await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?${query.toString()}`, {
    headers: supabaseHeaders(config),
  });
  if (!response.ok) {
    throw new Error(`Supabase read failed (${response.status}): ${await response.text()}`);
  }
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return json({
    payload: isCheckOnly ? null : (row?.payload ?? null),
    updatedAt: Number(row?.updated_at) || 0,
  });
}

async function handleClinicStatePut(request, config) {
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

  const updatedAt = Number(payload.updatedAt) || Date.now();

  const existingUpdatedAt = await fetchExistingUpdatedAt(config, roomId);
  if (existingUpdatedAt > updatedAt) {
    return json({ saved: false, reason: 'Stale data' }, 200);
  }

  const upsertRes = await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?on_conflict=room_id`, {
    method: 'POST',
    headers: supabaseHeaders(config, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify({ room_id: roomId, payload, updated_at: updatedAt }),
  });

  if (!upsertRes.ok) {
    return json({
      error: 'Supabase upsert failed',
      status: upsertRes.status,
      details: await upsertRes.text(),
    }, 502);
  }

  return json({ saved: true, updatedAt });
}

export const onRequest = async (context) => {
  try {
    const { request, env, params } = context;
    const route = params.path?.[0];

    const config = getServerConfig(env);
    if (!config.baseUrl) return json({ error: 'Missing env SUPABASE_URL' }, 500);
    if (!config.serviceKey) return json({ error: 'Missing env SUPABASE_SERVICE_ROLE_KEY' }, 500);
    if (!config.sessionSecret) return json({ error: 'Missing env SUPABASE_SESSION_SECRET' }, 500);
    if (!/^https:\/\/[^/]+$/i.test(config.baseUrl)) {
      return json({ error: 'SUPABASE_URL must be an HTTPS project URL.' }, 500);
    }

    if (route === 'auth') {
      if (!['GET', 'POST', 'DELETE'].includes(request.method)) {
        return json({ error: 'Method not allowed' }, 405);
      }
      return await handleAuth(request, config);
    }

    if (route === 'clinic-state') {
      if (!['GET', 'PUT'].includes(request.method)) {
        return json({ error: 'Method not allowed' }, 405);
      }
      if (request.method === 'GET') {
        return await handleClinicStateGet(new URL(request.url), config);
      }
      return await handleClinicStatePut(request, config);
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
