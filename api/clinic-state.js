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

function getServerConfig(env) {
  const baseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!baseUrl || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables.');
  }
  if (!/^https:\/\/[^/]+$/i.test(baseUrl)) {
    throw new Error('SUPABASE_URL must be an HTTPS project URL.');
  }

  return { baseUrl, serviceKey };
}

async function callSupabase(config, path, init = {}) {
  const response = await fetch(`${config.baseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase error (${response.status}): ${detail}`);
  }

  return response;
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
    const config = getServerConfig(env);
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

      // clientUpdatedAt থাকলে আগে শুধু updated_at চেক করে পরিবর্তন না থাকলে payload আনবে না
      if (!isCheckOnly && clientUpdatedAt > 0) {
        const metaQuery = new URLSearchParams({
          select: 'updated_at',
          room_id: `eq.${roomId}`,
          limit: '1',
        });
        const metaRes = await callSupabase(config, `clinic_sync_state?${metaQuery.toString()}`);
        const metaRows = await metaRes.json();
        const serverUpdatedAt = Number(Array.isArray(metaRows) ? metaRows[0]?.updated_at : 0) || 0;

        if (serverUpdatedAt <= clientUpdatedAt) {
          return jsonResponse(200, {
            payload: null,
            updatedAt: serverUpdatedAt,
            unchanged: true,
          });
        }
      }

      const query = new URLSearchParams({
        select: isCheckOnly ? 'updated_at' : 'payload,updated_at',
        room_id: `eq.${roomId}`,
        limit: '1',
      });

      const response = await callSupabase(config, `clinic_sync_state?${query.toString()}`);
      const rows = await response.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      const serverUpdatedAt = Number(row?.updated_at) || 0;

      if (isCheckOnly) {
        return jsonResponse(200, {
          payload: null,
          updatedAt: serverUpdatedAt,
          unchanged: false,
        });
      }

      return jsonResponse(200, {
        payload: row?.payload ?? null,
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

    const existingRes = await callSupabase(
      config,
      `clinic_sync_state?${new URLSearchParams({
        select: 'updated_at',
        room_id: `eq.${roomId}`,
        limit: '1',
      }).toString()}`
    );
    const existingRows = await existingRes.json();
    const currentDbUpdatedAt = Number(Array.isArray(existingRows) ? existingRows[0]?.updated_at : 0) || 0;

    if (currentDbUpdatedAt > 0 && updatedAt <= currentDbUpdatedAt) {
      return jsonResponse(200, {
        saved: false,
        skipped: true,
        updatedAt: currentDbUpdatedAt,
      });
    }

    await callSupabase(config, 'clinic_sync_state?on_conflict=room_id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        room_id: roomId,
        payload,
        updated_at: updatedAt,
      }),
    });

    return jsonResponse(200, { saved: true, updatedAt });
  } catch (error) {
    console.error('Clinic state API failed:', error);
    return jsonResponse(503, {
      error: 'ক্লাউড ডেটাবেসে সংযোগ করা যায়নি।',
      detail: error?.message || 'Unknown error',
    });
  }
}