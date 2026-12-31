import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { isValidUserId, resolveEventernoteTargetUrl } from '../../cloudflare-worker/worker.js';

test('Cloudflare Worker validates userId strictly', () => {
  assert.equal(isValidUserId('sample_user'), true);
  assert.equal(isValidUserId('user-name.01'), true);
  assert.equal(isValidUserId(''), false);
  assert.equal(isValidUserId('../admin'), false);
  assert.equal(isValidUserId('foo..bar'), false);
  assert.equal(isValidUserId('bad/path'), false);
});

test('Cloudflare Worker builds safe Eventernote URLs from userId and year', () => {
  const res = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=2026&page=1'
  );
  assert.equal(res.ok, true);
  assert.equal(
    res.url,
    'https://www.eventernote.com/users/sample_user/events/?year=2026&limit=1000'
  );

  const page2 = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=2025&page=2'
  );
  assert.equal(page2.ok, true);
  assert.equal(
    page2.url,
    'https://www.eventernote.com/users/sample_user/events/?year=2025&limit=1000&page=2'
  );

  const monthSlice = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=2026&month=8&limit=1&page=13'
  );
  assert.equal(monthSlice.ok, true);
  assert.equal(
    monthSlice.url,
    'https://www.eventernote.com/users/sample_user/events/?year=2026&month=8&limit=1&page=13'
  );
});

test('Cloudflare Worker rejects invalid years, months, limits, and SSRF URLs', () => {
  const badYear = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=1990'
  );
  assert.equal(badYear.ok, false);
  assert.equal(badYear.status, 400);

  const badMonth = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=2026&month=13'
  );
  assert.equal(badMonth.ok, false);
  assert.equal(badMonth.status, 400);

  const badLimit = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?userId=sample_user&year=2026&limit=0'
  );
  assert.equal(badLimit.ok, false);
  assert.equal(badLimit.status, 400);

  const ssrf = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?url=http://169.254.169.254/latest/meta-data/'
  );
  assert.equal(ssrf.ok, false);
  assert.equal(ssrf.status, 403);

  const otherHost = resolveEventernoteTargetUrl(
    'https://eventrecap-proxy.example.workers.dev/?url=https://evil.example.com/users/test/events'
  );
  assert.equal(otherHost.ok, false);
  assert.equal(otherHost.status, 403);
});

test('Cloudflare Worker handles OPTIONS preflight and /health check cleanly', async () => {
  const preflight = await worker.fetch(
    new Request('https://eventrecap-proxy.example.workers.dev/', { method: 'OPTIONS' }),
    { ALLOWED_ORIGIN: 'https://example.github.io' }
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://example.github.io');

  const health = await worker.fetch(
    new Request('https://eventrecap-proxy.example.workers.dev/health', { method: 'GET' }),
    {}
  );
  assert.equal(health.status, 200);
  const body = await health.json();
  assert.equal(body.status, 'ok');
});
