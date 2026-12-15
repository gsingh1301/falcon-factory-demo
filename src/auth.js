import crypto from 'node:crypto';
import { Router } from 'express';

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_LOGIN = 'Invalid email or password';

const users = new Map(); // email -> { salt, hash }
const sessions = new Map(); // sid -> email
const failures = new Map(); // email -> [timestamps]

const hashPassword = (password, salt) => crypto.scryptSync(password, salt, 64);
const DUMMY_SALT = crypto.randomBytes(16);

function recentFailures(email) {
  const cutoff = Date.now() - WINDOW_MS;
  const list = (failures.get(email) || []).filter((t) => t > cutoff);
  if (list.length) failures.set(email, list);
  else failures.delete(email);
  return list;
}

function readSid(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === 'sid') return part.slice(i + 1).trim();
  }
  return null;
}

export function currentUser(req) {
  const sid = readSid(req);
  return sid && sessions.has(sid) ? sessions.get(sid) : null;
}

export const authRouter = Router();

authRouter.post('/signup', (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  if (typeof rawEmail !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Invalid email address' });
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  if (users.has(email)) return res.status(409).json({ error: 'Email already registered' });
  const salt = crypto.randomBytes(16);
  users.set(email, { salt, hash: hashPassword(password, salt) });
  res.status(201).json({ email });
});

authRouter.post('/login', (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  if (typeof rawEmail !== 'string' || typeof password !== 'string') {
    return res.status(401).json({ error: BAD_LOGIN });
  }
  const email = rawEmail.trim().toLowerCase();
  if (recentFailures(email).length >= MAX_FAILS) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again later.' });
  }
  const user = users.get(email);
  const actual = hashPassword(password, user ? user.salt : DUMMY_SALT);
  const ok = user && crypto.timingSafeEqual(actual, user.hash);
  if (!ok) {
    failures.set(email, [...recentFailures(email), Date.now()]);
    return res.status(401).json({ error: BAD_LOGIN });
  }
  failures.delete(email);
  const sid = crypto.randomBytes(32).toString('hex');
  sessions.set(sid, email);
  res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Lax; Path=/`);
  res.json({ email });
});

authRouter.get('/me', (req, res) => {
  const email = currentUser(req);
  if (!email) return res.status(401).json({ error: 'Not signed in' });
  res.json({ email });
});

authRouter.post('/logout', (req, res) => {
  const sid = readSid(req);
  if (sid) sessions.delete(sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.status(204).end();
});

export function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
