import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('GET /about.html returns the About page', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/about.html`);
    assert.equal(res.status, 200);
    assert.ok((await res.text()).includes('About Falcon'));
  } finally {
    server.close();
  }
});
