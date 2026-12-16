// Falcon factory · review phase · post one reviewer's verdict as a PR review.
// Always posts something (even when the agent crashed), so the factory's PR watcher never waits
// forever. Event is COMMENT: the verdict is in the hidden marker and the text, not in GitHub's
// approve / request-changes state (main needs no approvals; a human merges).
//
//   node post.mjs --result result.json --repo-name owner/repo --number 12 --sha <head>
//                 --reviewer A --job acceptance --model <id>
//   QA (qa-publish job only, never on a runner that ran PR code):
//                 --evidence <dir>  pushes the screenshots and video to the orphan branch qa-evidence
//                 under pr-<number>/<sha7>/ and embeds the screenshots in the review. If that push fails
//                 the review is still posted, with the artifact link only.
//   --dry-run prints the review instead of pushing or posting; --dry-run-push-fail also simulates a
//   failed push.
import { existsSync, lstatSync, openSync, readFileSync, readSync, readdirSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: a } = parseArgs({
  options: {
    ...Object.fromEntries(['result', 'repo-name', 'number', 'sha', 'reviewer', 'job', 'model', 'evidence'].map((k) => [k, { type: 'string' }])),
    'dry-run': { type: 'boolean' },
    'dry-run-push-fail': { type: 'boolean' },
  },
});
if (!/^[\w.-]+\/[\w.-]+$/.test(a['repo-name'] ?? '') || !/^\d+$/.test(a.number ?? '') || !/^[0-9a-f]{40,64}$/.test(a.sha ?? '')) {
  throw new Error('--repo-name owner/repo, --number <digits> and --sha <full hex sha> are required');
}
const dryRun = a['dry-run'] || a['dry-run-push-fail'];
const sha7 = a.sha.slice(0, 7);

const missing = (why) => ({ verdict: 'error', summary: `PR Review Agent ${a.reviewer} did not produce a result (${why}).`, criteria: [], comments: [] });
let r;
try {
  r = existsSync(a.result) ? JSON.parse(readFileSync(a.result, 'utf8')) : missing('the job failed before the agent finished');
} catch {
  r = missing('its result file could not be read');
}
// The result comes from a runner that ran PR code: keep the verdict to the known values and stop
// its text from opening an HTML comment that could pass for the factory's marker.
const verdict = ['pass', 'fail', 'error'].includes(r.verdict) ? r.verdict : 'error';
const safe = (s) => String(s ?? '').replace(/<!--/g, '&lt;!--');

const icon = { pass: '✅ passed', fail: '❌ changes needed', error: '⚠️ could not finish' }[verdict];
const marker = `<!-- falcon-pr-review reviewer=${a.reviewer} sha=${a.sha} verdict=${verdict} -->`;
const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
const runUrl = GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;
const inline = (r.comments ?? []).map((c) => ({ path: c.path, line: c.line, side: 'RIGHT', body: `${c.blocking ? '**Blocking:**' : '_Nit:_'} ${safe(c.body)}` }));

async function api(method, path, payload) {
  const res = await fetch(`https://api.github.com/repos/${a['repo-name']}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, json, text };
}

// ---- QA evidence: pick the files, push them to the qa-evidence branch, link them ----
const BRANCH = 'qa-evidence';
const SAFE_NAME = /^[A-Za-z0-9._-]+\.(png|webm)$/;
const MAGIC = { png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], webm: [0x1a, 0x45, 0xdf, 0xa3] };
const MB = 1024 * 1024;
const CAP = { png: 2 * MB, webm: 25 * MB };
const MAX_IMAGES = 12;
const MAX_VIDEOS = 2;
const AUTHOR = { name: 'Falcon Factory QA', email: '41898282+github-actions[bot]@users.noreply.github.com' };
const mentions = (text) => [...String(text ?? '').matchAll(/(?<![\w.-])criterion-[\w-]+\.png/g)].map((m) => m[0]);
const urlFor = (name) => `https://github.com/${a['repo-name']}/blob/${BRANCH}/pr-${a.number}/${sha7}/${name}?raw=true`;
const img = (name) => `  <img src="${urlFor(name)}" alt="${name}" width="600">`;

function hasMagic(path, bytes) {
  const buf = Buffer.alloc(bytes.length);
  const fd = openSync(path, 'r');
  try { readSync(fd, buf, 0, bytes.length, 0); } finally { closeSync(fd); }
  return bytes.every((b, i) => buf[i] === b);
}

function pickEvidence(dir) {
  const skipped = [];
  const ok = { png: [], webm: [] };
  let unsafeNames = 0;
  for (const name of existsSync(dir) ? readdirSync(dir).sort() : []) {
    const m = SAFE_NAME.exec(name);
    if (!m) {
      if (/\.(png|webm)$/i.test(name)) unsafeNames++;
      continue;
    }
    const ext = m[1];
    const st = lstatSync(join(dir, name));
    if (!st.isFile()) skipped.push(`${name} (not a regular file)`);
    else if (st.size > CAP[ext]) skipped.push(`${name} (${(st.size / MB).toFixed(1)} MB, over the ${CAP[ext] / MB} MB cap)`);
    else if (!hasMagic(join(dir, name), MAGIC[ext])) skipped.push(`${name} (not a real ${ext.toUpperCase()} file)`);
    else ok[ext].push(name);
  }
  if (unsafeNames) skipped.push(`${unsafeNames} file(s) with a name outside [A-Za-z0-9._-]`);
  const wanted = [...new Set((r.criteria ?? []).flatMap((c) => mentions(c.evidence)))].filter((n) => ok.png.includes(n));
  const images = [...wanted, ...ok.png.filter((n) => !wanted.includes(n))];
  images.slice(MAX_IMAGES).forEach((n) => skipped.push(`${n} (over the ${MAX_IMAGES}-image cap)`));
  ok.webm.slice(MAX_VIDEOS).forEach((n) => skipped.push(`${n} (over the ${MAX_VIDEOS}-video cap)`));
  return { dir, images: images.slice(0, MAX_IMAGES), videos: ok.webm.slice(0, MAX_VIDEOS), skipped };
}

// Git Data API: no git credentials on disk and no shell. A parallel PR can move the branch between
// our read and our write (422, not a fast-forward / ref exists); then re-read it and commit on top.
async function publishEvidence({ dir, images, videos }) {
  if (a['dry-run-push-fail']) throw new Error('simulated push failure (dry run)');
  if (dryRun) return;
  const tree = [];
  for (const name of [...images, ...videos]) {
    const b = await api('POST', '/git/blobs', { content: readFileSync(join(dir, name)).toString('base64'), encoding: 'base64' });
    if (!b.ok) throw new Error(`upload of ${name} failed (${b.status})`);
    tree.push({ path: `pr-${a.number}/${sha7}/${name}`, mode: '100644', type: 'blob', sha: b.json.sha });
  }
  for (let attempt = 1; ; attempt++) {
    const ref = await api('GET', `/git/ref/heads/${BRANCH}`);
    if (!ref.ok && ref.status !== 404) throw new Error(`reading the ${BRANCH} branch failed (${ref.status})`);
    const parent = ref.ok ? ref.json.object.sha : null;
    let baseTree = null;
    if (parent) {
      const pc = await api('GET', `/git/commits/${parent}`);
      if (!pc.ok) throw new Error(`reading the ${BRANCH} head failed (${pc.status})`);
      baseTree = pc.json.tree.sha;
    }
    const t = await api('POST', '/git/trees', { ...(baseTree ? { base_tree: baseTree } : {}), tree });
    if (!t.ok) throw new Error(`creating the tree failed (${t.status})`);
    const c = await api('POST', '/git/commits', {
      message: `QA evidence for PR #${a.number} at ${sha7}`, tree: t.json.sha, parents: parent ? [parent] : [], author: AUTHOR, committer: AUTHOR,
    });
    if (!c.ok) throw new Error(`creating the commit failed (${c.status})`);
    const u = parent
      ? await api('PATCH', `/git/refs/heads/${BRANCH}`, { sha: c.json.sha, force: false })
      : await api('POST', '/git/refs', { ref: `refs/heads/${BRANCH}`, sha: c.json.sha });
    if (u.ok) return;
    if (u.status !== 422 || attempt >= 5) throw new Error(`updating the ${BRANCH} branch failed (${u.status})`);
    console.log(`${BRANCH} moved under us (attempt ${attempt}), retrying on top of it`);
    await new Promise((done) => setTimeout(done, 1000 * attempt + Math.floor(Math.random() * 1000)));
  }
}

let ev = null; // { images, videos, skipped, published, error }
if (a.job === 'qa' && a.evidence) {
  ev = { images: [], videos: [], skipped: [], published: false, error: null };
  try {
    ev = { ...ev, ...pickEvidence(a.evidence) };
    if (ev.images.length || ev.videos.length) {
      await publishEvidence(ev);
      ev.published = true;
      console.log(`${dryRun ? 'dry run, would publish' : 'published'} ${ev.images.length} screenshot(s) and ${ev.videos.length} video(s) to ${BRANCH}/pr-${a.number}/${sha7}/`);
    }
  } catch (e) {
    ev.error = e.message;
    console.error(`could not publish the QA evidence, posting the review without it: ${e.message}`);
  }
}
const shown = new Set(ev?.published ? ev.images : []);
const criterionImages = (c) => [...new Set(mentions(c.evidence))].filter((n) => shown.has(n)).map(img);
const mentioned = new Set((r.criteria ?? []).flatMap((c) => mentions(c.evidence)));
const otherImages = [...shown].filter((n) => !mentioned.has(n));

const evidenceLines = () => {
  if (a.job !== 'qa') return [];
  const out = [];
  if (otherImages.length) out.push('**Screenshots**', ...otherImages.flatMap((n) => [`- \`${n}\``, img(n)]), '');
  if (ev?.published) ev.videos.forEach((n) => out.push(`▶ Video of the QA session: ${urlFor(n)}`, ''));
  if (ev?.error) out.push(`_Could not publish the screenshots and video to the \`${BRANCH}\` branch (${ev.error}); they are in the artifact below._`, '');
  if (ev?.skipped.length) out.push(`_Not published: ${ev.skipped.join('; ')}._`, '');
  if (runUrl) out.push(`Video and screenshots: ${runUrl} (artifact pr-qa-evidence-${sha7})`, '');
  return out;
};

// The saved e2e suite's numbers (review.mjs reads them from the Playwright report) and C's suggested specs.
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const savedSuiteLines = () => {
  const s = r.e2e;
  if (a.job !== 'qa' || !s || typeof s !== 'object') return [];
  const failed = (Array.isArray(s.failures) ? s.failures : []).map((f) => String(f?.id ?? f?.title ?? '').replace(/</g, '&lt;'));
  return [
    `**Saved browser tests (e2e)**: ${num(s.passed)} passed, ${num(s.failed)} failed, ${num(s.skipped)} skipped${num(s.fixed) ? `, ${num(s.fixed)} known bug(s) fixed` : ''}${s.error ? ' · the suite reported an error' : ''}${failed.length ? ` · failed: ${failed.join(', ')}` : ''}`,
    '',
  ];
};
// QA only: the change's type (review.mjs computes it in code) and what C did for it. From a runner that ran
// PR code: the type must be a known one and journey IDs plain words.
const QA_PLAN = {
  ui: 'browser checks of each criterion + saved browser tests',
  mixed: 'browser checks of each criterion + saved browser tests',
  api: 'saved browser tests + API checks, no browser exploring',
  logic: 'saved browser tests + API checks, no browser exploring',
  docs: 'docs only, the app was not started',
};
const qaTypeOf = () => (a.job === 'qa' && r.qaType && Object.hasOwn(QA_PLAN, r.qaType.type) ? r.qaType : null);
const typeLines = () => {
  const t = qaTypeOf();
  if (!t) return [];
  const journeys = (Array.isArray(t.journeys) ? t.journeys : []).map(String).filter((j) => /^[A-Za-z0-9._-]{1,80}$/.test(j));
  return [`**Change type:** ${t.type}${journeys.length ? ` · touches ${journeys.join(', ')}` : ''} → ${QA_PLAN[t.type]}`, ''];
};
const MAX_PROPOSALS = 3;
const MAX_CODE = 12_000;
// A fence longer than any backtick run in the code, so the code cannot close it.
const fence = (code) => '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
const proposalLines = () => {
  if (a.job !== 'qa' || !Array.isArray(r.proposed_e2e)) return [];
  return r.proposed_e2e.slice(0, MAX_PROPOSALS).flatMap((p) => {
    const file = /^[A-Za-z0-9._-]+\.spec\.mjs$/.test(p?.file ?? '') ? p.file : 'proposed.spec.mjs';
    const journey = String(p?.journey_id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'no journey ID';
    let code = safe(p?.code).replace(/\s+$/, '');
    if (code.length > MAX_CODE) code = `${code.slice(0, MAX_CODE)}\n// (truncated)`;
    const f = fence(code);
    return ['<details>', `<summary>Suggested e2e test to save as <code>e2e/${file}</code> (${journey})</summary>`, '', `${f}js`, code, f, '', '</details>', ''];
  });
};

const body = (withInline) => [
  marker,
  `### 🧐 PR Review Agent ${a.reviewer} · ${a.job} · \`${a.model}\` · ${icon}`,
  '',
  safe(r.summary),
  '',
  ...typeLines(),
  ...(r.criteria?.length ? ['**Acceptance criteria**', ...r.criteria.flatMap((c) => [`- ${c.ok ? '✅' : '❌'} ${safe(c.criterion)} → ${safe(c.evidence)}`, ...criterionImages(c)]), ''] : []),
  ...savedSuiteLines(),
  ...(r.regressions?.length ? ['**Regression smoke**', ...r.regressions.map((g) => `- ${g.ok ? '✅' : '❌'} ${safe(g.page)} → ${safe(g.note)}`), ''] : []),
  ...(a.job === 'qa' ? ['**Console errors and failed requests**', ...(r.console_errors?.length ? r.console_errors.map((e) => `- ${String(e).replace(/</g, '&lt;')}`) : [['ui', 'mixed', undefined].includes(qaTypeOf()?.type) ? '- none' : '- none (no browser ran for this change type)']), ''] : []),
  ...proposalLines(),
  ...evidenceLines(),
  ...(!withInline && inline.length ? ['**Comments**', ...(r.comments ?? []).map((c) => `- \`${c.path}:${c.line}\` ${c.blocking ? '**Blocking:**' : '_Nit:_'} ${safe(c.body)}`), ''] : []),
  `_Review phase · commit ${sha7}${r.durationSec ? ` · ${r.durationSec}s` : ''}${r.costUsd != null ? ` · API-equivalent estimate $${Number(r.costUsd).toFixed(2)}, nothing charged` : ''}. Falcon Factory reads this verdict and decides the next step._`,
].join('\n');

if (dryRun) {
  console.log(`--- dry run: review body (${inline.length} inline comment(s) not shown) ---`);
  console.log(body(true));
  console.log('--- end of review body ---');
  if (verdict === 'error') process.exit(1);
  process.exit(0);
}

const postReview = (withInline) =>
  api('POST', `/pulls/${a.number}/reviews`, { commit_id: a.sha, event: 'COMMENT', body: body(withInline), ...(withInline && inline.length ? { comments: inline } : {}) });

// Inline comments fail (422) when a line is outside the diff; then post them in the review body.
let res = await postReview(true);
if (!res.ok && inline.length) {
  console.log(`inline comments rejected (${res.status}), posting them in the review body`);
  res = await postReview(false);
}
if (!res.ok) {
  console.error(`could not post the review: ${res.status} ${res.text.slice(0, 500)}`);
  process.exit(1);
}
console.log(`posted: PR Review Agent ${a.reviewer} ${verdict}`);
if (verdict === 'error') process.exit(1); // make the failed run visible in the Actions tab
