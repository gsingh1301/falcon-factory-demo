import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('GET /team.html returns the team page', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/team.html`);
    assert.equal(res.status, 200);
    assert.ok((await res.text()).includes('Falcon Team'));
  } finally {
    server.close();
  }
});
