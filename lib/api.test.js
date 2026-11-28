import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/index.js';

function invoke(url, method = 'GET') {
  const req = { url, method, headers: {} };
  const res = {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers = {}) { this.status = status; this.headers = headers; },
    end(body = '') { this.body = body; },
  };
  return handler(req, res).then(() => ({ status: res.status, headers: res.headers, body: JSON.parse(res.body || 'null') }));
}

test('healthz is lightweight and does not probe upstream providers', async () => {
  const result = await invoke('/healthz');
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.delivery, 'direct');
});

test('manifest advertises FrikiMusic-compatible direct delivery', async () => {
  const result = await invoke('/manifest.json');
  assert.equal(result.status, 200);
  assert.equal(result.body.id, 'dev.frikimusic.hires');
  assert.equal(result.body.delivery, 'direct');
  assert.ok(result.body.resources.includes('search'));
  assert.ok(result.body.resources.includes('stream'));
});

test('versioned manifest and search routes are aliases', async () => {
  const manifest = await invoke('/api/v1/addon/manifest');
  assert.equal(manifest.status, 200);
  const search = await invoke('/api/v1/search?q=%20');
  assert.equal(search.status, 200);
  assert.deepEqual(search.body.tracks, []);
});

test('unknown routes and unsupported methods are rejected', async () => {
  assert.equal((await invoke('/missing')).status, 404);
  assert.equal((await invoke('/healthz', 'POST')).status, 405);
});
