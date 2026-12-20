#!/usr/bin/env node
// The cold reader's list: every inline-code token, CLI flag and bold term of a lesson, in reading order, with the line
// where it FIRST appears. A reviewer goes down the list and asks of each entry: was it explained here, or explicitly
// parked (frontmatter `deferred`)? Deterministic text scan; it judges nothing.
//
//   node course/tools/terms-first-use.mjs --lesson NN [--all] [--json] [--content course/content]
//
//   --all    also list repeat uses (default: first appearances only)
//   --json   machine-readable: { lesson, terms, dense, flagRuns, deferred }
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { denseParagraphs, scanTerms, splitBody } from './lib/terms.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const content = path.resolve(ROOT, arg('content') ?? 'course/content');
const want = arg('lesson');
if (!want || argv.includes('--help')) { console.log('usage: node course/tools/terms-first-use.mjs --lesson NN [--all] [--json] [--content <dir>]'); process.exit(want ? 0 : 2); }
const id = /^\d+$/.test(want) ? want.padStart(2, '0') : want;
const cur = JSON.parse(readFileSync(path.join(content, 'curriculum.json'), 'utf8'));
const dir = id === 'sample' ? path.join(content, '_sample') : cur.lessons[id] ? path.join(content, 'lessons', cur.lessons[id].slug) : undefined;
if (!dir) { console.error(`Lesson "${want}" is not in curriculum.json.`); process.exit(2); }
const file = path.join(dir, 'lesson.md');
if (!existsSync(file)) { console.error(`Lesson ${id} is not written yet (${path.relative(ROOT, file)} does not exist).`); process.exit(1); }

const raw = readFileSync(file, 'utf8');
const { lines, first } = splitBody(raw);
const scan = scanTerms(lines, first);
let deferred = [];
try { const d = matter(raw).data?.deferred; if (Array.isArray(d)) deferred = d.filter((x) => x && typeof x.what === 'string'); } catch { /* the validator reports YAML problems */ }
/** A term counts as parked when a `deferred` entry mentions it (or it mentions the entry's code token). */
const parkedBy = (text) => deferred.find((d) => d.what.includes(text) || [...d.what.matchAll(/`([^`]+)`/g)].some((m) => text.includes(m[1])));
const terms = scan.terms.filter((t) => argv.includes('--all') || t.first).map((t) => { const p = parkedBy(t.text); return { ...t, parked: p ? String(p.where) : undefined }; });
const dense = denseParagraphs(scan, 2);

if (argv.includes('--json')) {
  console.log(JSON.stringify({ lesson: id, file: path.relative(ROOT, file), terms, dense, flagRuns: scan.flagRuns, deferred }, null, 2));
  process.exit(0);
}
const kinds = { code: 'code', flag: 'flag', bold: 'term' };
console.log(`Lesson ${id} — ${path.relative(ROOT, file)}`);
console.log(`${terms.filter((t) => t.first).length} first appearances (${scan.terms.filter((t) => t.first && t.kind === 'code').length} code tokens, ${scan.terms.filter((t) => t.first && t.kind === 'flag').length} flags, ${scan.terms.filter((t) => t.first && t.kind === 'bold').length} bold terms); ${deferred.length} parked in the frontmatter.\n`);
console.log('line  kind  first use' + (argv.includes('--all') ? ' (· = seen before)' : ''));
for (const t of terms) {
  const where = t.where === 'command' ? '  [in a command block]' : t.where === 'title' ? '  [in a heading or box title]' : '';
  console.log(`${String(t.line).padStart(4)}  ${kinds[t.kind].padEnd(4)}  ${t.first ? ' ' : '·'} ${t.text}${where}${t.parked ? `  → parked: ${t.parked}` : ''}`);
}
if (dense.length) {
  console.log(`\nParagraphs that introduce more than two new terms (${dense.length}):`);
  for (const p of dense) console.log(`${String(p.line).padStart(4)}  ${p.count} new: ${p.terms.join(' · ')}`);
}
if (scan.flagRuns.length) {
  console.log(`\nSentences that name three or more flags (${scan.flagRuns.length}):`);
  for (const r of scan.flagRuns) console.log(`${String(r.line).padStart(4)}  ${r.flags.join(' ')}  |  ${r.sentence}`);
}
if (deferred.length) {
  console.log('\nParked for later (frontmatter `deferred`):');
  for (const d of deferred) console.log(`      ${d.what}  → ${d.where}`);
}
