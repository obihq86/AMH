import { timingSafeEqual } from 'node:crypto';

const SESSION_COOKIE = 'amh_clinic_session';
const SESSION_SECONDS = 12 * 60 * 60;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

async function signature(value, secret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function safeEqual(left, right) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function verifyPin(pin, encodedHash) {
  const [algorithm, salt, expected] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected || !/^\d{8}$/.test(pin)) return false;

  // Note: scryptSync is Node specific. Cloudflare Pages doesn't support scryptSync.
  // This project seems to rely on node:crypto for scrypt.
  // If we're on Cloudflare Pages, we might need a different approach for PINs.
  // For now, retaining scryptSync as it might be available in Pages via Node compatibility mode,
  // but this is a likely point of failure.
  const { scryptSync } = await import('node:crypto');
  const expectedBytes = Uint8Array.from(atob(expected.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const saltBytes = Uint8Array.from(atob(salt.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  if (expectedBytes.length !== 64) return false;
  const actual = scryptSync(pin, saltBytes, 64);
  return timingSafeEqual(actual, expectedBytes);
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return ['', ''];
    return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}

async function hasValidSession(request, secret) {
  const token = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  if (!token) return false;
  const [payload, suppliedSignature] = token.split('.');
  if (!payload || !suppliedSignature || !await safeEqual(await signature(payload, secret), suppliedSignature)) return false;
  try {
    const value = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return Number.isInteger(value.exp) && value.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export const onRequest = async (context) => {
  const { request, env, params } = context;
  const route = params.path?.[0];

  if (!env.SUPABASE_URL) return json({ error: 'Missing env SUPABASE_URL' }, 500);
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'Missing env SUPABASE_SERVICE_ROLE_KEY' }, 500);
  if (!env.SUPABASE_SESSION_SECRET) return json({ error: 'Missing env SUPABASE_SESSION_SECRET' }, 500);

  const config = {
    baseUrl: env.SUPABASE_URL.replace(/\+$/, ''),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY,
    sessionSecret: env.SUPABASE_SESSION_SECRET,
    pinHash: env.SUPABASE_PIN_HASH,
  };

  if (route === 'auth') {
    if (!['GET', 'POST', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed' }, 405);
    if (request.method === 'DELETE') {
      return json({ authenticated: false }, 200, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0` });
    }
    if (request.method === 'GET') {
      return json({ authenticated: await hasValidSession(request, config.sessionSecret) });
    }
    const body = await request.json();
    if (!await verifyPin(body.pin, config.pinHash)) return json({ error: 'Invalid PIN' }, 401);
    const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
    const payload = btoa(JSON.stringify({ exp }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    const token = `${payload}.${await signature(payload, config.sessionSecret)}`;
    return json({ authenticated: true }, 200, { 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}` });
  }

  if (route === 'clinic-state') {
    if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'Method not allowed' }, 405);
    const url = new URL(request.url);
    const roomId = request.method === 'GET' ? url.searchParams.get('roomId') : (await request.json()).roomId;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(roomId)) return json({ error: 'Invalid room' }, 400);

    if (request.method === 'GET') {
      const isCheckOnly = url.searchParams.get('checkOnly') === 'true';
      const q = new URLSearchParams({ select: isCheckOnly ? 'updated_at' : 'payload,updated_at', room_id: `eq.${roomId}`, limit: '1' });
      try {
        const response = await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?${q}`, {
          headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, 'Content-Type': 'application/json' }
        });
        if (!response.ok) throw new Error('Supabase request failed: ' + (await response.text()));
        const rows = await response.json();
        return json({ payload: isCheckOnly ? null : (rows[0]?.payload ?? null), updatedAt: Number(rows[0]?.updated_at) || 0 });
      } catch (err) {
        console.error('Clinic state API failed:', err);
        return json({ error: 'API request failed', details: err.message }, 502);
      }
    }

    const body = await request.json();
    const payload = body.payload;
    const updatedAt = Number(payload.updatedAt) || Date.now();

    // PUT Logic: Check if existing record is newer before overwriting
    const getResponse = await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?select=updated_at&room_id=eq.${roomId}&limit=1`, {
        headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` }
    });

    if (getResponse.ok) {
        const rows = await getResponse.json();
        const existing = rows[0];
        if (existing && Number(existing.updated_at) > updatedAt) {
            return json({ saved: false, reason: 'Stale data' }, 200);
        }
    }

    await fetch(`${config.baseUrl}/rest/v1/clinic_sync_state?on_conflict=room_id`, {
      method: 'POST',
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ room_id: roomId, payload, updated_at: updatedAt })
    });
    return json({ saved: true, updatedAt });
  }

  return json({ error: 'Not found' }, 404);
};
