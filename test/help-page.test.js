import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('GET /help.html returns the travel help page', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/help.html`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Travel help/);
  } finally {
    server.close();
  }
});
