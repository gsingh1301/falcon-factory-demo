import crypto from 'node:crypto';
import { Router } from 'express';
import { currentUser, escapeHtml } from './auth.js';

const MAX_TRIPS = 20;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NOT_FOUND = { error: 'Trip not found' };

const trips = new Map(); // id -> { owner, trip }

function isRealDate(s) {
  if (typeof s !== 'string') return false;
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

// Returns { error } or { value } for a full set of trip fields.
function validate({ destination, startDate, endDate, notes }) {
  if (typeof destination !== 'string') return { error: 'Destination is required' };
  const dest = destination.trim();
  if (dest.length < 1 || dest.length > 80) return { error: 'Destination must be 1-80 characters' };
  if (!isRealDate(startDate)) return { error: 'Start date must be a real date (YYYY-MM-DD)' };
  if (!isRealDate(endDate)) return { error: 'End date must be a real date (YYYY-MM-DD)' };
  if (endDate < startDate) return { error: 'End date must not be before start date' };
  if (notes === undefined || notes === null) notes = '';
  if (typeof notes !== 'string' || notes.length > 500) return { error: 'Notes must be at most 500 characters' };
  return { value: { destination: dest, startDate, endDate, notes } };
}

const isObject = (b) => b !== null && typeof b === 'object' && !Array.isArray(b);

function userTrips(email) {
  return [...trips.values()]
    .filter((e) => e.owner === email)
    .map((e) => e.trip)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt));
}

export const tripsRouter = Router();

tripsRouter.use((req, res, next) => {
  const email = currentUser(req);
  if (!email) return res.status(401).json({ error: 'Not signed in' });
  req.email = email;
  next();
});

tripsRouter.post('/', (req, res) => {
  if (!isObject(req.body)) return res.status(400).json({ error: 'Trip details are required' });
  const result = validate(req.body);
  if (result.error) return res.status(400).json({ error: result.error });
  if (userTrips(req.email).length >= MAX_TRIPS) {
    return res.status(409).json({ error: `You can save at most ${MAX_TRIPS} trips` });
  }
  const trip = { id: crypto.randomUUID(), ...result.value, createdAt: new Date().toISOString() };
  trips.set(trip.id, { owner: req.email, trip });
  res.status(201).json(trip);
});

tripsRouter.get('/', (req, res) => {
  let list = userTrips(req.email);
  if (req.query.upcoming === '1') {
    const today = new Date().toISOString().slice(0, 10);
    list = list.filter((t) => t.endDate >= today);
  }
  res.json(list);
});

tripsRouter.get('/summary', (req, res) => {
  const now = new Date().toISOString().slice(0, 10);
  const list = userTrips(req.email);
  const upcoming = list.filter((t) => t.startDate > now);
  res.json({ total: list.length, upcoming: upcoming.length, nextTrip: upcoming[0] ?? null });
});

function owned(req, res) {
  const entry = trips.get(req.params.id);
  if (!entry || entry.owner !== req.email) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  return entry;
}

tripsRouter.get('/:id', (req, res) => {
  const entry = owned(req, res);
  if (entry) res.json(entry.trip);
});

tripsRouter.patch('/:id', (req, res) => {
  const entry = owned(req, res);
  if (!entry) return;
  if (!isObject(req.body)) return res.status(400).json({ error: 'Trip details are required' });
  const merged = { ...entry.trip };
  for (const k of ['destination', 'startDate', 'endDate', 'notes']) {
    if (k in req.body) merged[k] = req.body[k];
  }
  const result = validate(merged);
  if (result.error) return res.status(400).json({ error: result.error });
  entry.trip = { ...entry.trip, ...result.value };
  res.json(entry.trip);
});

tripsRouter.delete('/:id', (req, res) => {
  const entry = owned(req, res);
  if (!entry) return;
  trips.delete(req.params.id);
  res.status(204).end();
});

const today = () => new Date().toISOString().slice(0, 10);
const BADGE = '<span class="badge-upcoming">Upcoming</span>';

function countText(n) {
  if (n === 0) return 'No trips yet';
  return n === 1 ? 'You have 1 trip' : `You have ${n} trips`;
}

function nextText(t) {
  return t ? `Next trip: ${t.destination} on ${t.startDate}` : 'No upcoming trips';
}

export function tripsPage(req, res) {
  const email = currentUser(req);
  if (!email) return res.redirect(302, '/login.html');
  const now = today();
  const items = userTrips(email)
    .map(
      (t) => `<li data-id="${escapeHtml(t.id)}">${escapeHtml(t.destination)} (${escapeHtml(t.startDate)} to ${escapeHtml(t.endDate)})${
        t.startDate > now ? ` ${BADGE}` : ''
      }${
        t.notes ? ` - ${escapeHtml(t.notes)}` : ''
      } <button class="delete" data-id="${escapeHtml(t.id)}">Delete</button></li>`,
    )
    .join('\n');
  res.type('html').send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>My trips</title>
<style>
.badge-upcoming { background: #2e7d32; color: #fff; padding: 1px 6px; border-radius: 4px; font-size: 0.8em; }
</style>
</head>
<body>
<h1>My trips</h1>
<p id="trip-count">${escapeHtml(countText(userTrips(email).length))}</p>
<p id="next-trip">${escapeHtml(nextText(userTrips(email).find((t) => t.startDate > now)))}</p>
<ul id="trips">
${items}
</ul>
<form id="trip-form">
<input id="destination" placeholder="Destination" maxlength="80">
<input id="startDate" type="date">
<input id="endDate" type="date">
<input id="notes" placeholder="Notes" maxlength="500">
<button type="submit" id="add">Add trip</button>
</form>
<p id="error" role="alert"></p>
<p><a href="/account">Account</a></p>
<script>
const err = document.getElementById('error');
async function fail(res) {
  let msg = 'Something went wrong';
  try { msg = (await res.json()).error || msg; } catch {}
  err.textContent = msg;
}
document.getElementById('trip-form').onsubmit = async (e) => {
  e.preventDefault();
  err.textContent = '';
  const res = await fetch('/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      destination: document.getElementById('destination').value,
      startDate: document.getElementById('startDate').value,
      endDate: document.getElementById('endDate').value,
      notes: document.getElementById('notes').value,
    }),
  });
  if (res.ok) {
    e.target.reset();
    await refresh();
  } else await fail(res);
};
document.getElementById('trips').onclick = async (e) => {
  const b = e.target.closest('button.delete');
  if (!b) return;
  err.textContent = '';
  const res = await fetch('/api/trips/' + encodeURIComponent(b.dataset.id), { method: 'DELETE' });
  if (res.ok) await refresh();
  else await fail(res);
};
async function refresh() {
  const res = await fetch('/api/trips');
  if (!res.ok) return fail(res);
  const list = await res.json();
  const today = new Date().toISOString().slice(0, 10);
  const ul = document.getElementById('trips');
  ul.replaceChildren(...list.map((t) => {
    const li = document.createElement('li');
    li.dataset.id = t.id;
    li.append(t.destination + ' (' + t.startDate + ' to ' + t.endDate + ')');
    if (t.startDate > today) {
      const badge = document.createElement('span');
      badge.className = 'badge-upcoming';
      badge.textContent = 'Upcoming';
      li.append(' ', badge);
    }
    li.append((t.notes ? ' - ' + t.notes : '') + ' ');
    const b = document.createElement('button');
    b.className = 'delete';
    b.dataset.id = t.id;
    b.textContent = 'Delete';
    li.append(b);
    return li;
  }));
  const sres = await fetch('/api/trips/summary');
  if (sres.ok) {
    const next = (await sres.json()).nextTrip;
    document.getElementById('next-trip').textContent =
      next ? 'Next trip: ' + next.destination + ' on ' + next.startDate : 'No upcoming trips';
  }
  document.getElementById('trip-count').textContent =
    list.length === 0 ? 'No trips yet' : list.length === 1 ? 'You have 1 trip' : 'You have ' + list.length + ' trips';
}
</script>
</body>
</html>`);
}
