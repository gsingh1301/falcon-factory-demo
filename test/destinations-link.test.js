import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('destinations page links to help page', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/destinations.html`);
    assert.equal(res.status, 200);
    assert.ok((await res.text()).includes('href="/help.html"'));
    const help = await fetch(`http://localhost:${port}/help.html`);
    assert.equal(help.status, 200);
  } finally {
    server.close();
  }
});
