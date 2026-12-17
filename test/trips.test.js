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

const send = (base, method, path, body, sid) =>
  fetch(base + path, {
    method,
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(sid ? { Cookie: `sid=${sid}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function signIn(base, email) {
  await send(base, 'POST', '/api/auth/signup', { email, password: 'password1' });
  const res = await send(base, 'POST', '/api/auth/login', { email, password: 'password1' });
  return /sid=([0-9a-f]+)/.exec(res.headers.get('set-cookie'))[1];
}

const trip = (o = {}) => ({ destination: 'Paris', startDate: '2030-05-01', endDate: '2030-05-10', ...o });

test('create requires a session and returns the trip', async () => {
  await withServer(async (base) => {
    assert.equal((await send(base, 'POST', '/api/trips', trip())).status, 401);
    assert.equal((await send(base, 'GET', '/api/trips')).status, 401);
    const sid = await signIn(base, 'create@example.com');
    const res = await send(base, 'POST', '/api/trips', { ...trip({ destination: '  Rome ', notes: 'hi' }), evil: 1, owner: 'x' }, sid);
    assert.equal(res.status, 201);
    const t = await res.json();
    assert.deepEqual(Object.keys(t).sort(), ['createdAt', 'destination', 'endDate', 'id', 'notes', 'startDate']);
    assert.equal(t.destination, 'Rome');
    assert.equal(t.notes, 'hi');
    assert.match(t.id, /^[0-9a-f-]{36}$/);
    assert.ok(!Number.isNaN(Date.parse(t.createdAt)));
    const t2 = await (await send(base, 'POST', '/api/trips', trip(), sid)).json();
    assert.notEqual(t.id, t2.id);
    assert.equal(t2.notes, '');
  });
});

test('validation rejects bad input', async () => {
  await withServer(async (base) => {
    const sid = await signIn(base, 'valid@example.com');
    const bad = [
      trip({ destination: '   ' }),
      trip({ destination: 'x'.repeat(81) }),
      trip({ destination: 5 }),
      trip({ startDate: '2026-02-30' }),
      trip({ endDate: '2026-13-01' }),
      trip({ startDate: '2026-2-3' }),
      trip({ startDate: undefined }),
      trip({ startDate: '2030-05-10', endDate: '2030-05-01' }),
      trip({ notes: 'n'.repeat(501) }),
      trip({ notes: 7 }),
    ];
    for (const b of bad) {
      const res = await send(base, 'POST', '/api/trips', b, sid);
      assert.equal(res.status, 400, JSON.stringify(b));
      assert.ok((await res.json()).error);
    }
    assert.equal((await send(base, 'POST', '/api/trips', trip({ destination: 'x'.repeat(80), notes: 'n'.repeat(500) }), sid)).status, 201);
    assert.deepEqual(await (await send(base, 'GET', '/api/trips', undefined, sid)).json().then((l) => l.length), 1);
  });
});

test('list is sorted and upcoming filters past trips', async () => {
  await withServer(async (base) => {
    const sid = await signIn(base, 'list@example.com');
    const today = new Date().toISOString().slice(0, 10);
    for (const [d, s, e] of [['C', '2031-01-01', '2031-01-02'], ['A', '2000-01-01', '2000-01-05'], ['B', today, today]]) {
      await send(base, 'POST', '/api/trips', { destination: d, startDate: s, endDate: e }, sid);
    }
    const all = await (await send(base, 'GET', '/api/trips', undefined, sid)).json();
    assert.deepEqual(all.map((t) => t.destination), ['A', 'B', 'C']);
    const up = await (await send(base, 'GET', '/api/trips?upcoming=1', undefined, sid)).json();
    assert.deepEqual(up.map((t) => t.destination), ['B', 'C']);
  });
});

test('get, patch and delete work for the owner', async () => {
  await withServer(async (base) => {
    const sid = await signIn(base, 'owner@example.com');
    const t = await (await send(base, 'POST', '/api/trips', trip(), sid)).json();
    const got = await send(base, 'GET', `/api/trips/${t.id}`, undefined, sid);
    assert.equal(got.status, 200);
    assert.deepEqual(await got.json(), t);
    const patched = await send(base, 'PATCH', `/api/trips/${t.id}`, { destination: 'Oslo', id: 'zzz', extra: 1 }, sid);
    assert.equal(patched.status, 200);
    const p = await patched.json();
    assert.equal(p.destination, 'Oslo');
    assert.equal(p.id, t.id);
    assert.equal(p.startDate, t.startDate);
    assert.equal(p.extra, undefined);
    assert.equal((await send(base, 'PATCH', `/api/trips/${t.id}`, { endDate: '2030-04-01' }, sid)).status, 400);
    assert.equal((await send(base, 'PATCH', `/api/trips/${t.id}`, { startDate: '2030-02-30' }, sid)).status, 400);
    assert.equal((await send(base, 'PATCH', `/api/trips/${t.id}`, { notes: 'n'.repeat(501) }, sid)).status, 400);
    assert.equal((await send(base, 'PATCH', `/api/trips/${t.id}`, { destination: '' }, sid)).status, 400);
    assert.equal((await send(base, 'DELETE', `/api/trips/${t.id}`, undefined, sid)).status, 204);
    assert.equal((await send(base, 'GET', `/api/trips/${t.id}`, undefined, sid)).status, 404);
  });
});

test('users cannot see or change each other\'s trips; 404 bodies match', async () => {
  await withServer(async (base) => {
    const a = await signIn(base, 'a-own@example.com');
    const b = await signIn(base, 'b-own@example.com');
    const t = await (await send(base, 'POST', '/api/trips', trip(), a)).json();
    assert.deepEqual(await (await send(base, 'GET', '/api/trips', undefined, b)).json(), []);
    const missing = await send(base, 'GET', '/api/trips/does-not-exist', undefined, b);
    assert.equal(missing.status, 404);
    const missingBody = await missing.text();
    for (const [method, body] of [['GET'], ['PATCH', { destination: 'Hacked' }], ['DELETE']]) {
      const res = await send(base, method, `/api/trips/${t.id}`, body, b);
      assert.equal(res.status, 404);
      assert.equal(await res.text(), missingBody);
    }
    const still = await (await send(base, 'GET', `/api/trips/${t.id}`, undefined, a)).json();
    assert.equal(still.destination, 'Paris');
  });
});

test('at most 20 trips per user', async () => {
  await withServer(async (base) => {
    const a = await signIn(base, 'limit-a@example.com');
    const b = await signIn(base, 'limit-b@example.com');
    for (let i = 0; i < 20; i++) assert.equal((await send(base, 'POST', '/api/trips', trip(), a)).status, 201);
    const over = await send(base, 'POST', '/api/trips', trip(), a);
    assert.equal(over.status, 409);
    assert.ok((await over.json()).error);
    assert.equal((await send(base, 'POST', '/api/trips', trip(), b)).status, 201);
    const list = await (await send(base, 'GET', '/api/trips', undefined, a)).json();
    assert.equal((await send(base, 'DELETE', `/api/trips/${list[0].id}`, undefined, a)).status, 204);
    assert.equal((await send(base, 'POST', '/api/trips', trip(), a)).status, 201);
  });
});

test('/trips page redirects without a session and escapes values', async () => {
  await withServer(async (base) => {
    const anon = await send(base, 'GET', '/trips');
    assert.equal(anon.status, 302);
    assert.equal(anon.headers.get('location'), '/login.html');
    const sid = await signIn(base, 'page@example.com');
    await send(base, 'POST', '/api/trips', trip({ destination: '<script>alert(1)</script>', notes: '"><img src=x>' }), sid);
    const res = await send(base, 'GET', '/trips', undefined, sid);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!html.includes('<img src=x>'));
    assert.ok(html.includes('2030-05-01'));
    for (const id of ['destination', 'startDate', 'endDate', 'notes', 'error']) assert.ok(html.includes(`id="${id}"`));
    const account = await (await send(base, 'GET', '/account', undefined, sid)).text();
    assert.ok(account.includes('href="/trips"'));
  });
});

const dayOffset = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test('summary with no trips and when signed out', async () => {
  await withServer(async (base) => {
    const out = await send(base, 'GET', '/api/trips/summary');
    assert.equal(out.status, 401);
    assert.deepEqual(await out.json(), { error: 'Not signed in' });
    const sid = await signIn(base, 'sum-empty@example.com');
    const res = await send(base, 'GET', '/api/trips/summary', undefined, sid);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { total: 0, upcoming: 0, nextTrip: null });
  });
});

test('summary counts past, today and future trips', async () => {
  await withServer(async (base) => {
    const sid = await signIn(base, 'sum-mix@example.com');
    const mk = async (destination, startDate, endDate) =>
      (await send(base, 'POST', '/api/trips', { destination, startDate, endDate }, sid)).json();
    await mk('Past', dayOffset(-10), dayOffset(-5));
    await mk('Today', dayOffset(0), dayOffset(1));
    await mk('Later', dayOffset(30), dayOffset(32));
    const soon1 = await mk('Soon1', dayOffset(5), dayOffset(6));
    await mk('Soon2', dayOffset(5), dayOffset(7));
    const res = await send(base, 'GET', '/api/trips/summary', undefined, sid);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.total, 5);
    assert.equal(body.upcoming, 3);
    assert.deepEqual(body.nextTrip, soon1);
    const byId = await send(base, 'GET', '/api/trips/' + soon1.id, undefined, sid);
    assert.equal(byId.status, 200);
  });
});

test('summary keeps users apart', async () => {
  await withServer(async (base) => {
    const a = await signIn(base, 'sum-a@example.com');
    const b = await signIn(base, 'sum-b@example.com');
    await send(base, 'POST', '/api/trips', { destination: 'A', startDate: dayOffset(3), endDate: dayOffset(4) }, a);
    assert.deepEqual(await (await send(base, 'GET', '/api/trips/summary', undefined, b)).json(), { total: 0, upcoming: 0, nextTrip: null });
    const sa = await (await send(base, 'GET', '/api/trips/summary', undefined, a)).json();
    assert.equal(sa.total, 1);
    assert.equal(sa.nextTrip.destination, 'A');
  });
});
