// Falcon factory · review phase · the change's type, for PR Review Agent C (QA).
// The same rules as the factory's building-phase classifier (factory lib/ticket-type.mjs), so both phases
// agree on a change's type. Code decides; no agent is asked.
//   (a) the changed files, (b) docs/feature-map.md: journeys whose files the PR changes, (c) the ticket's wording.
//   → { type: 'ui'|'api'|'logic'|'docs'|'mixed', affectedJourneys: [{ id, spec }], reasons: [..], tags: [..] }
const TEST = [/^e2e\//, /(^|\/)tests?\//, /(^|\/)__tests__\//, /\.(test|spec)\.[cm]?[jt]sx?$/];
const UI = [/^public\//, /(^|\/)templates\//, /(^|\/)views\//, /\.(html?|css|scss|sass|less|jsx|tsx|vue|svelte|ejs|hbs|pug|njk)$/i];
const DOCS = [/^docs\//, /\.(md|mdx|markdown|rst|adoc)$/i];
const CONFIG = (f) => /\.(json|ya?ml|toml)$/i.test(f) && !/^src\//.test(f);
const API_PATH = /(^|\/)(routes?|api|controllers?|handlers?|endpoints?)(\/|\.)/i;

export function fileKind(f) {
  if (TEST.some((r) => r.test(f))) return 'test';
  if (UI.some((r) => r.test(f))) return 'ui';
  if (DOCS.some((r) => r.test(f))) return 'docs';
  if (CONFIG(f)) return 'config';
  return 'code';
}

// Every path a git diff touches, deleted files included.
export function changedPaths(diff) {
  const out = new Set();
  for (const block of String(diff ?? '').split(/^diff --git /m).slice(1)) {
    const head = block.split('\n', 1)[0].replaceAll('"', '');
    const i = head.lastIndexOf(' b/');
    if (i < 0) continue;
    const deleted = /^deleted file mode /m.test(block.split(/^@@|^GIT binary patch/m)[0]);
    out.add(deleted && head.startsWith('a/') ? head.slice(2, i) : head.slice(i + 3));
  }
  return [...out];
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const paths = (cell) => {
  const ticked = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
  return (ticked.length ? ticked : cell.split(',')).map((s) => s.replace(/[*`]/g, '').trim()).filter(Boolean);
};

// The journeys table: a markdown table whose header has ID, Files and Spec columns. → [{ id, files, spec }]
export function parseFeatureMap(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].trim().startsWith('|') || !/^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) continue;
    const head = cells(lines[i]).map((c) => c.toLowerCase().replace(/[*`]/g, ''));
    const col = { id: head.findIndex((c) => c === 'id'), files: head.findIndex((c) => /^files?$/.test(c)), spec: head.findIndex((c) => /^specs?$/.test(c)) };
    if (Object.values(col).some((n) => n < 0)) continue;
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j++) {
      const row = cells(lines[j]);
      const id = (row[col.id] ?? '').replace(/[*`]/g, '').trim();
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) continue;
      out.push({ id, files: paths(row[col.files] ?? ''), spec: paths(row[col.spec] ?? '')[0] ?? null });
    }
  }
  return out;
}

const UI_WORDS = /\b(pages?|click(?:s|ed|ing)?|buttons?|shows?|shown|visible|forms?|links?|headings?|screens?|displays?|displayed)\b/gi;
const API_WORDS = [/\b(?:GET|POST|PUT|PATCH|DELETE)\s+\//, /\bAPI\b/, /\bendpoints?\b/i, /\bstatus(?: code)?\s+[1-5]\d\d\b/i, /\bJSON\b/, /\/api\//];
const wordingOf = (title, text) => `${title ?? ''}\n${String(text ?? '').split('\n').filter((l) => !/^\s*[-*]?\s*\**(files|pr size override)\**\s*:/i.test(l)).join('\n')}`;

// The ticket part of a factory PR description: from "## Ticket" to "## Building phase" (the building phase's
// own report mentions screenshots and pages, which must not count as the ticket's wording).
export function ticketPart(body) {
  const s = String(body ?? '');
  const start = s.search(/^## Ticket\b/m);
  const end = s.search(/^## Building phase\b/m);
  return s.slice(start >= 0 ? start : 0, end > start ? end : undefined);
}

export function classify({ title = '', text = '', files = [], featureMap = null }) {
  const kinds = { ui: [], docs: [], config: [], code: [], test: [] };
  for (const f of files) kinds[fileKind(f)].push(f);
  const words = wordingOf(title, text);
  const uiWords = [...new Set([...words.matchAll(UI_WORDS)].map((m) => m[1].toLowerCase()))];
  const apiWording = API_WORDS.some((r) => r.test(words));
  const reasons = [];
  for (const k of ['ui', 'code', 'config', 'docs', 'test']) if (kinds[k].length) reasons.push(`${k} files: ${kinds[k].join(', ')}`);
  if (uiWords.length) reasons.push(`UI wording in the ticket: ${uiWords.map((w) => `"${w}"`).join(', ')}`);
  if (apiWording) reasons.push('API wording in the ticket');

  const uiSignal = kinds.ui.length > 0 || uiWords.length > 0;
  const apiSignal = apiWording || kinds.code.some((f) => API_PATH.test(f));
  let type;
  if (!files.length) type = 'logic';
  else if (kinds.docs.length && !kinds.ui.length && !kinds.code.length && !kinds.config.length && !kinds.test.length) type = 'docs';
  else if (kinds.ui.length && !kinds.code.length) type = 'ui';
  else if (kinds.code.length && uiSignal) type = 'mixed';
  else if (kinds.code.length) type = apiSignal ? 'api' : 'logic';
  else type = 'logic';

  const tags = [];
  if (kinds.ui.length) tags.push(`UI files: ${kinds.ui.slice(0, 2).join(', ')}${kinds.ui.length > 2 ? ` +${kinds.ui.length - 2} more` : ''}`);
  if (kinds.code.length && uiWords.length) tags.push('UI wording');
  if (type === 'api') tags.push(apiWording ? 'API wording' : 'API code');
  if (type === 'logic') tags.push(kinds.code.length ? 'code, no UI or API signal' : kinds.config.length ? 'config only' : kinds.test.length ? 'tests only' : 'no changed files');
  if (type === 'docs') tags.push('docs only');

  let affectedJourneys = [];
  if (featureMap === null) tags.push('no feature map');
  else if (type !== 'docs') {
    const changed = new Set(files);
    affectedJourneys = parseFeatureMap(featureMap).filter((j) => j.files.some((f) => changed.has(f)) || (j.spec && changed.has(j.spec))).map((j) => ({ id: j.id, spec: j.spec }));
    if (affectedJourneys.length) reasons.push(`journeys touched: ${affectedJourneys.map((j) => j.id).join(', ')}`);
  }
  return { type, affectedJourneys, reasons, tags };
}
