function validRoomId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
}

function jsonResponse(status, data, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function getD1Binding(env) {
  // Cloudflare Pages -> Settings -> Functions -> Bindings-এ D1 নাম 'DB' (বা 'CLINIC_DB') রাখুন
  return env?.DB || env?.CLINIC_DB || env?.D1_DB || null;
}

async function ensureD1Table(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS clinic_sync_state (
        room_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    )
    .run();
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

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        Allow: 'GET, PUT, OPTIONS',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (!['GET', 'PUT'].includes(method)) {
    return jsonResponse(405, { error: 'Method not allowed.' }, { Allow: 'GET, PUT, OPTIONS' });
  }

  try {
    const db = getD1Binding(env);
    if (!db) {
      return jsonResponse(503, {
        error: 'Cloudflare D1 binding (DB) পাওয়া যায়নি।',
        detail: 'Pages Settings -> Functions -> Bindings-এ D1 database-কে DB নামে bind করুন।',
      });
    }

    await ensureD1Table(db);

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 4_000_000) {
      return jsonResponse(413, { error: 'Clinic state is too large to save.' });
    }

    const url = new URL(request.url);

    if (method === 'GET') {
      const roomId = url.searchParams.get('roomId');
      if (!validRoomId(roomId)) {
        return jsonResponse(400, { error: 'Invalid room identifier.' });
      }

      const isCheckOnly = url.searchParams.get('checkOnly') === 'true';
      const clientUpdatedAt = Number(url.searchParams.get('clientUpdatedAt') || 0);

      if (!isCheckOnly && clientUpdatedAt > 0) {
        const metaRow = await db
          .prepare('SELECT updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1')
          .bind(roomId)
          .first();

        const serverUpdatedAt = Number(metaRow?.updated_at) || 0;
        if (serverUpdatedAt <= clientUpdatedAt) {
          return jsonResponse(200, {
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
            : 'SELECT payload, updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1'
        )
        .bind(roomId)
        .first();

      const serverUpdatedAt = Number(row?.updated_at) || 0;

      if (isCheckOnly) {
        return jsonResponse(200, {
          payload: null,
          updatedAt: serverUpdatedAt,
          unchanged: false,
        });
      }

      return jsonResponse(200, {
        payload: parsePayload(row?.payload),
        updatedAt: serverUpdatedAt,
        unchanged: false,
      });
    }

    // PUT রিকোয়েস্ট হ্যান্ডলিং
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON body.' });
    }

    const roomId = body?.roomId;
    if (!validRoomId(roomId)) {
      return jsonResponse(400, { error: 'Invalid room identifier.' });
    }

    const payload = body?.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return jsonResponse(400, { error: 'Invalid clinic state payload.' });
    }

    const serializedPayload = JSON.stringify(payload);
    const byteSize = new TextEncoder().encode(serializedPayload).length;
    if (byteSize > 4_000_000) {
      return jsonResponse(413, { error: 'Clinic state is too large to save.' });
    }

    const updatedAt = Number(payload.updatedAt) || Date.now();

    const existingRow = await db
      .prepare('SELECT updated_at FROM clinic_sync_state WHERE room_id = ? LIMIT 1')
      .bind(roomId)
      .first();

    const currentDbUpdatedAt = Number(existingRow?.updated_at) || 0;

    if (currentDbUpdatedAt > 0 && updatedAt <= currentDbUpdatedAt) {
      return jsonResponse(200, {
        saved: false,
        skipped: true,
        updatedAt: currentDbUpdatedAt,
      });
    }

    await db
      .prepare(
        `INSERT INTO clinic_sync_state (room_id, payload, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(room_id) DO UPDATE SET
           payload = excluded.payload,
           updated_at = excluded.updated_at`
      )
      .bind(roomId, serializedPayload, updatedAt)
      .run();

    return jsonResponse(200, { saved: true, updatedAt });
  } catch (error) {
    console.error('Clinic state API failed:', error);
    return jsonResponse(503, {
      error: 'ক্লাউড ডেটাবেসে সংযোগ করা যায়নি।',
      detail: error?.message || 'Unknown error',
    });
  }
}