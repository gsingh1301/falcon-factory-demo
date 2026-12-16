// Falcon factory · review phase · post one reviewer's verdict as a PR review.
// Always posts something (even when the agent crashed), so the factory's PR watcher never waits
// forever. Event is COMMENT: the verdict is in the hidden marker and the text, not in GitHub's
// approve / request-changes state (main needs no approvals; a human merges).
//
//   node post.mjs --result result.json --repo-name owner/repo --number 12 --sha <head>
//                 --reviewer A --job acceptance --model <id>
import { readFileSync, existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values: a } = parseArgs({
  options: Object.fromEntries(['result', 'repo-name', 'number', 'sha', 'reviewer', 'job', 'model'].map((k) => [k, { type: 'string' }])),
});
const r = existsSync(a.result)
  ? JSON.parse(readFileSync(a.result, 'utf8'))
  : { verdict: 'error', summary: `PR Review Agent ${a.reviewer} did not produce a result (the job failed before the agent finished).`, criteria: [], comments: [] };

const icon = { pass: '✅ passed', fail: '❌ changes needed', error: '⚠️ could not finish' }[r.verdict] ?? r.verdict;
const marker = `<!-- falcon-pr-review reviewer=${a.reviewer} sha=${a.sha} verdict=${r.verdict} -->`;
const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
const runUrl = GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;
const inline = (r.comments ?? []).map((c) => ({ path: c.path, line: c.line, side: 'RIGHT', body: `${c.blocking ? '**Blocking:**' : '_Nit:_'} ${c.body}` }));

const body = (withInline) => [
  marker,
  `### 🧐 PR Review Agent ${a.reviewer} · ${a.job} · \`${a.model}\` · ${icon}`,
  '',
  r.summary ?? '',
  '',
  ...(r.criteria?.length ? ['**Acceptance criteria**', ...r.criteria.map((c) => `- ${c.ok ? "✅" : "❌"} ${c.criterion} → ${c.evidence}`), ''] : []),
  ...(r.regressions?.length ? ['**Regression smoke**', ...r.regressions.map((g) => `- ${g.ok ? '✅' : '❌'} ${g.page} → ${g.note}`), ''] : []),
  ...(a.job === 'qa' ? ['**Console errors and failed requests**', ...(r.console_errors?.length ? r.console_errors.map((e) => `- ${String(e).replace(/</g, '&lt;')}`) : ['- none']), ''] : []),
  ...(a.job === 'qa' && runUrl ? [`Video and screenshots: ${runUrl} (artifact pr-qa-evidence-${a.sha.slice(0, 7)})`, ''] : []),
  ...(!withInline && inline.length ? ['**Comments**', ...(r.comments ?? []).map((c) => `- \`${c.path}:${c.line}\` ${c.blocking ? '**Blocking:**' : '_Nit:_'} ${c.body}`), ''] : []),
  `_Review phase · commit ${a.sha.slice(0, 7)}${r.durationSec ? ` · ${r.durationSec}s` : ''}${r.costUsd != null ? ` · API-equivalent estimate $${Number(r.costUsd).toFixed(2)}, nothing charged` : ''}. Falcon Factory reads this verdict and decides the next step._`,
].join('\n');

async function postReview(withInline) {
  const res = await fetch(`https://api.github.com/repos/${a['repo-name']}/pulls/${a.number}/reviews`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ commit_id: a.sha, event: 'COMMENT', body: body(withInline), ...(withInline && inline.length ? { comments: inline } : {}) }),
  });
  return { ok: res.ok, status: res.status, text: res.ok ? '' : await res.text() };
}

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
console.log(`posted: PR Review Agent ${a.reviewer} ${r.verdict}`);
if (r.verdict === 'error') process.exit(1); // make the failed run visible in the Actions tab
