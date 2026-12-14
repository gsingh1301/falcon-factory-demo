import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('contact page links to the team page', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const contact = await fetch(`http://localhost:${port}/contact.html`);
    assert.equal(contact.status, 200);
    assert.ok((await contact.text()).includes('href="/team.html"'));
    const team = await fetch(`http://localhost:${port}/team.html`);
    assert.equal(team.status, 200);
  } finally {
    server.close();
  }
});
