import express from 'express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authRouter, currentUser, escapeHtml } from './auth.js';
import { tripsRouter, tripsPage } from './trips.js';

export const app = express();
app.use(express.json());
app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

app.get('/api/version', (_req, res) => {
  res.json({ version });
});

app.use('/api/auth', authRouter);
app.use('/api/trips', tripsRouter);
app.get('/trips', tripsPage);

app.get('/account', (req, res) => {
  const email = currentUser(req);
  if (!email) return res.redirect(302, '/login.html');
  res.type('html').send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Account</title></head>
<body>
<nav id="account-nav"><a href="/">Home</a> <a href="/trips">Trips</a></nav>
<h1>Account</h1>
<p id="welcome">Welcome back, ${escapeHtml(email.split('@')[0])}</p>
<p>Signed in as ${escapeHtml(email)}</p>
<p><a href="/trips">My trips</a></p>
<button id="logout">Sign out</button>
<script>
document.getElementById('logout').onclick = async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login.html';
};
</script>
</body>
</html>`);
});
