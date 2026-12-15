import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

async function withServer(fn) {
  const server = app.listen(0);
  try {
    await fn(`http://localhost:${server.address().port}`);
  } finally {
    server.close();
  }
}

const post = (base, path, body, headers = {}) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const sidOf = (res) => /sid=([0-9a-f]+)/.exec(res.headers.get('set-cookie'))[1];

test('signup validates and rejects duplicates', async () => {
  await withServer(async (base) => {
    const ok = await post(base, '/api/auth/signup', { email: '  Su@Example.com ', password: 'password1' });
    assert.equal(ok.status, 201);
    assert.deepEqual(await ok.json(), { email: 'su@example.com' });
    assert.equal((await post(base, '/api/auth/signup', { email: 'nope', password: 'password1' })).status, 400);
    const short = await post(base, '/api/auth/signup', { email: 'short@example.com', password: '1234567' });
    assert.equal(short.status, 400);
    assert.ok((await short.json()).error);
    assert.equal((await post(base, '/api/auth/signup', { email: 'SU@example.com', password: 'password1' })).status, 409);
  });
});

test('signup rejects a very long email quickly', async () => {
  await withServer(async (base) => {
    const start = Date.now();
    const res = await post(base, '/api/auth/signup', { email: `a@${'.'.repeat(99000)}@`, password: 'password1' });
    assert.equal(res.status, 400);
    assert.ok(Date.now() - start < 1000);
  });
});

test('login sets a hardened cookie and fails identically for bad email/password', async () => {
  await withServer(async (base) => {
    await post(base, '/api/auth/signup', { email: 'login@example.com', password: 'password1' });
    const res = await post(base, '/api/auth/login', { email: 'LOGIN@example.com', password: 'password1' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { email: 'login@example.com' });
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /^sid=[0-9a-f]{64};/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);

    const wrong = await post(base, '/api/auth/login', { email: 'login@example.com', password: 'wrongpass1' });
    const unknown = await post(base, '/api/auth/login', { email: 'ghost@example.com', password: 'password1' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
  });
});

test('lockout after 5 failed logins', async () => {
  await withServer(async (base) => {
    await post(base, '/api/auth/signup', { email: 'lock@example.com', password: 'password1' });
    for (let i = 0; i < 5; i++) {
      const r = await post(base, '/api/auth/login', { email: 'lock@example.com', password: 'badpassword' });
      assert.equal(r.status, 401);
    }
    const locked = await post(base, '/api/auth/login', { email: 'lock@example.com', password: 'password1' });
    assert.equal(locked.status, 429);
  });
});

test('me, logout and account page', async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);
    assert.equal((await fetch(`${base}/account`, { redirect: 'manual' })).status, 302);

    const email = 'x<b>"&@example.com';
    await post(base, '/api/auth/signup', { email, password: 'password1' });
    const login = await post(base, '/api/auth/login', { email, password: 'password1' });
    assert.equal(login.status, 200);
    const cookie = `sid=${sidOf(login)}`;

    const me = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), { email });

    const page = await fetch(`${base}/account`, { headers: { cookie } });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('Signed in as x&lt;b&gt;&quot;&amp;@example.com'));
    assert.ok(!html.includes('<b>'));

    const out = await post(base, '/api/auth/logout', {}, { cookie });
    assert.equal(out.status, 204);
    assert.match(out.headers.get('set-cookie'), /^sid=;.*Max-Age=0/);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { cookie } })).status, 401);

    const redirect = await fetch(`${base}/account`, { redirect: 'manual' });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('location'), '/login.html');
  });
});
