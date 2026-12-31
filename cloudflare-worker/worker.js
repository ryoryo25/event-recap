/**
 * Cloudflare Worker proxy for EventRecap on GitHub Pages.
 *
 * Supports:
 *   GET /?userId=sample_user&year=2026&page=1   (recommended)
 *   GET /?url=https://www.eventernote.com/users/sample_user/events/?year=2026&limit=1000
 *
 * Optional Worker env var:
 *   ALLOWED_ORIGIN (e.g. "https://<your-name>.github.io") — defaults to "*"
 */

const VALID_USER_ID = /^[a-zA-Z0-9_.-]{1,64}$/;
const ALLOWED_PATH = /^\/users\/([a-zA-Z0-9_.-]{1,64})\/events\/?$/;

export function isValidUserId(userId) {
  if (typeof userId !== 'string') return false;
  const trimmed = userId.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.startsWith('.') || trimmed.endsWith('.')) {
    return false;
  }
  return VALID_USER_ID.test(trimmed);
}

export function resolveEventernoteTargetUrl(requestUrl) {
  const reqUrl = new URL(requestUrl);
  const userIdParam = reqUrl.searchParams.get('userId');

  // Mode 1 (recommended): explicit userId + year + optional page
  if (userIdParam !== null) {
    const userId = userIdParam.trim();
    if (!isValidUserId(userId)) {
      return { ok: false, status: 400, error: 'Invalid userId parameter' };
    }

    const yearRaw = reqUrl.searchParams.get('year');
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : new Date().getFullYear();
    if (!Number.isInteger(year) || year < 2000 || year > 2035) {
      return { ok: false, status: 400, error: 'Invalid year parameter' };
    }

    const monthRaw = reqUrl.searchParams.get('month');
    let month = null;
    if (monthRaw !== null && monthRaw !== '') {
      month = Number.parseInt(monthRaw, 10);
      if (!Number.isInteger(month) || month < 1 || month > 12) {
        return { ok: false, status: 400, error: 'Invalid month parameter' };
      }
    }

    const limitRaw = reqUrl.searchParams.get('limit');
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 1000;
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      return { ok: false, status: 400, error: 'Invalid limit parameter' };
    }

    const pageRaw = reqUrl.searchParams.get('page');
    const page = pageRaw ? Number.parseInt(pageRaw, 10) : 1;
    if (!Number.isInteger(page) || page < 1 || page > 1000) {
      return { ok: false, status: 400, error: 'Invalid page parameter' };
    }

    const query = new URLSearchParams({
      year: String(year),
    });
    if (month !== null) {
      query.set('month', String(month));
    }
    query.set('limit', String(limit));
    if (page > 1) {
      query.set('page', String(page));
    }

    return {
      ok: true,
      url: `https://www.eventernote.com/users/${encodeURIComponent(userId)}/events/?${query.toString()}`,
    };
  }

  // Mode 2 (backwards-compatible): strictly allowlisted Eventernote events URL
  const targetRaw = reqUrl.searchParams.get('url');
  if (!targetRaw) {
    return { ok: false, status: 400, error: 'Missing userId or url parameter' };
  }

  let target;
  try {
    target = new URL(targetRaw);
  } catch {
    return { ok: false, status: 400, error: 'Invalid url parameter' };
  }

  const pathMatch = target.pathname.match(ALLOWED_PATH);
  if (
    target.protocol !== 'https:' ||
    target.hostname !== 'www.eventernote.com' ||
    !pathMatch ||
    !isValidUserId(pathMatch[1])
  ) {
    return { ok: false, status: 403, error: 'Forbidden target URL' };
  }

  return { ok: true, url: target.toString() };
}

function buildCorsHeaders(request, env) {
  const configuredOrigin = env && typeof env.ALLOWED_ORIGIN === 'string' ? env.ALLOWED_ORIGIN.trim() : '';
  const reqOrigin = request.headers.get('Origin') || '';
  let allowOrigin = '*';
  if (configuredOrigin && configuredOrigin !== '*') {
    allowOrigin = reqOrigin === configuredOrigin ? configuredOrigin : configuredOrigin;
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const reqUrl = new URL(request.url);
    if (reqUrl.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok', service: 'eventrecap-worker' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const resolved = resolveEventernoteTargetUrl(request.url);
    if (!resolved.ok) {
      return new Response(JSON.stringify({ error: resolved.error }), {
        status: resolved.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    try {
      const upstream = await fetch(resolved.url, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
          'Cache-Control': 'no-cache',
        },
      });

      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      return new Response(JSON.stringify({ error: 'Failed to reach Eventernote' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  },
};
