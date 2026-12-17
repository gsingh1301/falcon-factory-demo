import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

async function getFaq() {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://localhost:${port}/faq.html`);
    return { res, html: await res.text() };
  } finally {
    server.close();
  }
}

test('GET /faq.html returns the FAQ with questions and answers', async () => {
  const { res, html } = await getFaq();
  assert.equal(res.status, 200);
  assert.match(html, /<h1>Frequently asked questions<\/h1>/);
  const pairs = html.match(/<h2>[^<]+<\/h2>\s*<p>/g) || [];
  assert.ok(pairs.length >= 3);
});

test('FAQ page has the question about changing or deleting trips', async () => {
  const { html } = await getFaq();
  const pairs = html.match(/<h2>[^<]+<\/h2>\s*<p>/g) || [];
  assert.ok(pairs.length >= 4);
  assert.match(html, /<h2>Can I change or delete a saved trip\?<\/h2>/);
});

test('FAQ page links back to home', async () => {
  const { html } = await getFaq();
  assert.match(html, /<a href="\/">/);
});
