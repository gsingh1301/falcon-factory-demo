import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('GET / serves public/index.html', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Falcon trips/);
  } finally {
    server.close();
  }
});

test('home page Trips link points to /trips, not /trips.html', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/`);
    const html = await res.text();
    assert.match(html, /<a\s+href="\/trips">Trips<\/a>/);
    assert.doesNotMatch(html, /\/trips\.html/);
  } finally {
    server.close();
  }
});
