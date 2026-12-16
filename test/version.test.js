import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { app } from '../src/app.js';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

test('GET /api/version returns the package.json version', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/api/version`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { version: pkg.version });
  } finally {
    server.close();
  }
});
