#!/usr/bin/env node
/**
 * validate-content.mjs — the P4 content gate for the Ledger course.
 *
 *   node course/tools/validate-content.mjs [--lesson NN[,NN…]] [--sample] [--skip-links] [--refresh-links]
 *                                          [--json] [--reference <dir>] [--require-all]
 *
 * Exit 0 only when every validated lesson passes. The full rule list is in course/tools/README.md.
 *
 * The validator applies the SAME parsing rules as the helper server (course/server/src/markdown.ts):
 *   - a ```diagram fence (first word of the info string) holds a JSON spec for the diagram kit;
 *   - a callout opens with `:::name` at column 0 and closes at the first following line that is exactly `:::`
 *     (callouts cannot nest; a `:::` line inside a code fence inside a callout still closes the callout).
 * The diagram kit (course/diagrams, TypeScript, zero deps) is loaded through tsx's `tsImport`, so there is no build step.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import { denseParagraphs, scanTerms } from './lib/terms.mjs';
import { fenceTracker } from './lib/fences.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PATHS = {
  content: path.join(ROOT, 'course', 'content'),
  lessons: path.join(ROOT, 'course', 'content', 'lessons'),
  sample: path.join(ROOT, 'course', 'content', '_sample'),
  curriculum: path.join(ROOT, 'course', 'content', 'curriculum.json'),
  kit: path.join(ROOT, 'course', 'diagrams', 'src', 'index.ts'),
  state: path.join(ROOT, '.course-state'),
  linkCache: path.join(ROOT, '.course-state', 'link-cache.json'),
  reference: process.env.LEDGER_REFERENCE_DIR ? path.resolve(process.env.LEDGER_REFERENCE_DIR) : path.join(ROOT, 'reference'),
};

// ---------------------------------------------------------------------------------------------------------------------
// Rule constants (one place to tune; README.md documents them)
// ---------------------------------------------------------------------------------------------------------------------
const LIMITS = {
  minutes: [20, 120],
  concepts: 2,
  files: 1,
  words: [700, 2600],
  keyideaMax: 2,
  caption: 20,
  look: 20,
  label: 40,
  widthOk: 560, // ≤ ok · 561–640 warn · > 640 fail
  widthMax: 640,
  quiz: [3, 5],
  question: 30,
  options: [3, 4],
  explanation: 20,
  hint: 40,
  timeout: [10, 1800],
  linkTimeoutMs: 15_000,
  linkConcurrency: 6,
  linkOkTtlMs: 24 * 3600_000,
  linkBadTtlMs: 3600_000,
};
const CALLOUTS = ['keyidea', 'intuition', 'jargon', 'definition', 'gotcha', 'trap', 'recipe', 'worked', 'docs', 'questions', 'answers', 'yourturn', 'tryit'];
const KIT_TYPES = ['boxes', 'stack', 'timeline', 'panels', 'tree', 'compare', 'sequence', 'map'];
// Format 3 ("INTUITION FIRST", CLAUDE.md): selected by `format: 3` in the frontmatter. No question cards, no answers
// panel, no word cap, no box or figure quotas. Lessons without the field are validated by the earlier rules.
const FORMAT3 = { wordsFloor: 400, wordsSplit: 6500, items: 3, newTermsPerParagraph: 2, flagsPerSentence: 3 };
// New-style ("prof-notes") lessons open with :::questions; see CLAUDE.md "PROF-NOTES STYLE".
const NEW_STYLE = { words: [1800, 2600], yourturnMin: 3, figuresWarn: 4, items: 3 };
const ORDERED_ITEM_RE = /^\d+[.)][ \t]+\S/;
const REQUIRED_H2 = ['the one thing to remember', 'questions this lesson answers', 'your task', 'where this fits', 'answers to the opening questions'];
const PLACEHOLDER_RE = /\bTODO\b|\bTBD\b|lorem ipsum|FIXME|XXX|\?\?\?|<placeholder>|coming soon/i;
const URL_RE = /https?:\/\/[^\s<>"'`\\)\]}]+/g;
const SKIP_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[^/]*\.local|example\.(com|org|net)|ledger\.dev)(:\d+)?$/i;
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 LedgerCourseValidator/1.0';

// Markdown syntax the server recognises (marked GFM + the callout block extension)
const CALLOUT_OPEN_RE = /^:::([a-z]+)(.*)$/;
const CALLOUT_CLOSE_RE = /^:::[ \t]*$/;
const HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;

// ---------------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------------
const USAGE = `Ledger content validator (P4 gate)

usage: node course/tools/validate-content.mjs [options]

  --lesson NN[,NN…]   validate only these lesson ids (repeatable; "sample" = course/content/_sample)
  --sample            same as --lesson sample
  --skip-links        do not request external URLs
  --refresh-links     ignore the link cache (.course-state/link-cache.json)
  --json              print machine-readable results on stdout (nothing else)
  --reference <dir>   answer-key repo for the files-vs-solution check (default: $LEDGER_REFERENCE_DIR or ./reference)
  --content <dir>     content root holding curriculum.json and lessons/ (default: course/content; useful for fixtures)
  --require-all       lessons without a lesson.md count as failures instead of "not written yet"
  -h, --help          this text

exit codes: 0 every validated lesson passed · 1 at least one failed · 2 usage or fatal error
`;

function parseArgs(argv) {
  const o = { lessons: [], skipLinks: false, refreshLinks: false, json: false, reference: null, content: null, requireAll: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) fatal(`${a} needs a value`);
      return v;
    };
    if (a === '--lesson' || a === '-l') o.lessons.push(...value().split(','));
    else if (a.startsWith('--lesson=')) o.lessons.push(...a.slice('--lesson='.length).split(','));
    else if (a === '--sample') o.lessons.push('sample');
    else if (a === '--skip-links') o.skipLinks = true;
    else if (a === '--refresh-links') o.refreshLinks = true;
    else if (a === '--json') o.json = true;
    else if (a === '--reference') o.reference = value();
    else if (a.startsWith('--reference=')) o.reference = a.slice('--reference='.length);
    else if (a === '--content') o.content = value();
    else if (a.startsWith('--content=')) o.content = a.slice('--content='.length);
    else if (a === '--require-all') o.requireAll = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else fatal(`unknown argument ${a}\n\n${USAGE}`);
  }
  o.lessons = o.lessons.map((s) => s.trim()).filter(Boolean).map((s) => (/^\d+$/.test(s) ? s.padStart(2, '0') : s));
  return o;
}

function fatal(msg) {
  process.stderr.write(`validate-content: ${msg}\n`);
  process.exit(2);
}

// ---------------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------------
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isInt = (v) => typeof v === 'number' && Number.isInteger(v);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const short = (s, n = 72) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Repo-relative when inside the repo, absolute otherwise (fixtures, --reference elsewhere). */
const rel = (p) => {
  const r = path.relative(ROOT, p);
  return r && !r.startsWith('..') ? r : p;
};

function readText(file) {
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

/** Parse a JSON file; returns { data } or { error }. */
function readJsonFile(file) {
  let raw;
  try {
    raw = readText(file);
  } catch (e) {
    return { error: `cannot read: ${e.message}`, raw: '' };
  }
  try {
    return { data: JSON.parse(raw), raw };
  } catch (e) {
    return { error: `invalid JSON: ${e.message}`, raw };
  }
}

/** Per-lesson result. */
class Report {
  constructor(ctx) {
    this.id = ctx.id;
    this.slug = ctx.slug;
    this.dir = ctx.dir;
    this.title = ctx.title;
    this.status = 'pending'; // pass | fail | not-written
    this.errors = [];
    this.warnings = [];
    this.notes = [];
    this.stats = {};
  }
  error(rule, message) {
    this.errors.push({ rule, message });
  }
  warn(rule, message) {
    this.warnings.push({ rule, message });
  }
  note(message) {
    this.notes.push(message);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Curriculum
// ---------------------------------------------------------------------------------------------------------------------
function loadCurriculum() {
  const { data, error } = readJsonFile(PATHS.curriculum);
  if (error) fatal(`${path.relative(ROOT, PATHS.curriculum)}: ${error}`);
  if (!isObj(data) || !Array.isArray(data.phases) || !isObj(data.lessons)) fatal('curriculum.json must have phases[] and lessons{}');
  const order = [];
  const byId = new Map();
  for (const phase of data.phases) {
    for (const rawId of phase.lessons ?? []) {
      const id = String(rawId).padStart(2, '0');
      const entry = data.lessons[id] ?? data.lessons[rawId];
      if (!entry) fatal(`curriculum.json: phase ${phase.id} lists lesson ${id} but lessons["${id}"] is missing`);
      const ctx = {
        id,
        slug: entry.slug,
        title: entry.title,
        phase: Number(phase.id),
        phaseTitle: phase.title,
        index: order.length,
        dir: path.join(PATHS.lessons, entry.slug),
        inCurriculum: true,
      };
      order.push(ctx);
      byId.set(id, ctx);
    }
  }
  for (const id of Object.keys(data.lessons)) {
    if (!byId.has(id)) fatal(`curriculum.json: lessons["${id}"] is not listed in any phase`);
  }
  return { order, byId };
}

const SAMPLE_CTX = {
  id: 'sample',
  slug: '_sample',
  title: '(sample lesson — not in the curriculum)',
  phase: 0,
  phaseTitle: 'sample',
  index: -1,
  dir: PATHS.sample,
  inCurriculum: false,
};

// ---------------------------------------------------------------------------------------------------------------------
// Diagram kit (TypeScript) via tsx
// ---------------------------------------------------------------------------------------------------------------------
async function loadKit() {
  let tsImport;
  try {
    ({ tsImport } = await import('tsx/esm/api'));
  } catch (e) {
    fatal(`cannot load tsx (needed to import the TypeScript diagram kit): ${e.message}`);
  }
  if (!existsSync(PATHS.kit)) fatal(`diagram kit not found at ${PATHS.kit}`);
  const kit = await tsImport(pathToFileURL(PATHS.kit).href, import.meta.url);
  for (const fn of ['validateDiagram', 'renderDiagram']) {
    if (typeof kit[fn] !== 'function') fatal(`diagram kit does not export ${fn}() — exports: ${Object.keys(kit).join(', ')}`);
  }
  return kit;
}

// ---------------------------------------------------------------------------------------------------------------------
// Markdown scan — mirrors course/server/src/markdown.ts (marked GFM fences + the ::: callout block extension)
// ---------------------------------------------------------------------------------------------------------------------
/**
 * @returns {{ headings: Array<{depth:number,text:string,line:number,inCallout:boolean}>,
 *             callouts: Array<{kind:string,arg:string,start:number,end?:number,lines:string[],closed:boolean,fences:number}>,
 *             fences: Array<{char:string,len:number,info:string,lang:string,start:number,end?:number,code:string[],inCallout:string|null}>,
 *             prose: Array<{line:number,text:string}>, errors: Array<{line:number,message:string}>, warnings: Array<{line:number,message:string}> }}
 */
function scanMarkdown(lines, firstLineNo) {
  const out = { headings: [], callouts: [], fences: [], prose: [], solutionProse: [], errors: [], warnings: [] };
  let fence = null;
  let callout = null;
  const fences = fenceTracker();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ln = firstLineNo + i;

    // The server's callout regex is non-greedy: the FIRST ":::" line closes the callout, even inside a code fence.
    if (callout && CALLOUT_CLOSE_RE.test(line)) {
      if (fence) {
        out.errors.push({ line: ln, message: `the ${fence.lang || 'code'} fence opened at line ${fence.start} is still open when :::${callout.kind} (line ${callout.start}) closes — the server ends the callout here and the fence leaks into the page` });
        fence = null;
      }
      callout.end = ln;
      callout.closed = true;
      out.callouts.push(callout);
      callout = null;
      continue;
    }

    if (fence) {
      if (fences.closes(line, fence.opened)) {
        fence.end = ln;
        out.fences.push(fence);
        if (callout) callout.fences++;
        fence = null;
      } else {
        fence.code.push(fences.strip(line, fence.opened));
      }
      continue;
    }

    // a fence indented under a list item ("10. …" puts its content at column 4) is still a fence: see lib/fences.mjs
    const fo = fences.open(line);
    if (fo) {
      const info = fo.info.trim();
      fence = { char: fo.fence[0], len: fo.fence.length, info, lang: info.split(/\s+/)[0] ?? '', start: ln, code: [], inCallout: callout ? callout.kind : null, opened: fo };
      if (callout) (callout.sep ? callout.solutionFences++ : callout.questionFences++);
      continue;
    }
    fences.see(line);

    if (line.startsWith(':::')) {
      const co = CALLOUT_OPEN_RE.exec(line);
      if (co) {
        if (callout) {
          out.errors.push({ line: ln, message: `:::${co[1]} opens inside :::${callout.kind} (line ${callout.start}) — callouts cannot nest; the server would close the outer one at the inner's ::: and print the rest as text` });
        } else {
          callout = { kind: co[1], arg: co[2].trim(), start: ln, lines: [], closed: false, fences: 0, sep: 0, solutionLines: [], questionFences: 0, solutionFences: 0 };
          continue;
        }
      } else if (CALLOUT_CLOSE_RE.test(line)) {
        out.errors.push({ line: ln, message: 'stray ::: with no open callout (renders as literal text)' });
        continue;
      } else {
        out.errors.push({ line: ln, message: `malformed callout marker "${short(line, 40)}" — write :::name (lowercase, no space) with an optional argument after a space` });
        continue;
      }
    } else if (/^\s+:::/.test(line)) {
      out.warnings.push({ line: ln, message: 'indented ::: marker — the server only recognises :::name at column 0 (or at the start of a list item)' });
    }

    const h = HEADING_RE.exec(line);
    if (h) {
      const text = (h[2] ?? '').replace(/(^|[ \t])#+[ \t]*$/, '').trim();
      out.headings.push({ depth: h[1].length, text, line: ln, inCallout: !!callout });
    }

    // :::yourturn — the first line that is exactly "---" (outside a code fence) splits question from solution
    if (callout && callout.kind === 'yourturn' && !callout.sep && /^---[ \t]*$/.test(line)) { callout.sep = ln; continue; }
    if (callout && callout.sep) { callout.solutionLines.push(line); out.solutionProse.push({ line: ln, text: line }); continue; }
    if (callout) callout.lines.push(line);
    out.prose.push({ line: ln, text: line });
  }

  if (fence) out.errors.push({ line: fence.start, message: `the ${fence.lang || 'code'} fence opened at line ${fence.start} is never closed` });
  if (callout) {
    out.errors.push({ line: callout.start, message: `:::${callout.kind} opened at line ${callout.start} is never closed with a ::: line (the server prints it as plain text)` });
    out.callouts.push(callout);
  }
  return out;
}

function normHeading(text) {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s:.!—–-]+$/, '')
    .toLowerCase();
}

/** Prose words: runs of letters/digits, optionally joined by punctuation (pom.xml, spring-boot-starter → 1 word each). */
function countWords(proseLines) {
  const text = proseLines
    .map((p) => p.text)
    .join('\n')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, ' ');
  return (text.match(/[\p{L}\p{N}]+(?:[^\s\p{L}\p{N}]+[\p{L}\p{N}]+)*/gu) ?? []).length;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 2 — frontmatter
// ---------------------------------------------------------------------------------------------------------------------
function checkFrontmatter(data, ctx, curriculum, rep, diagramCount, noTask = false) {
  const R = 'frontmatter';
  const quoteHint = (v) => (typeof v === 'number' ? ` (YAML read ${JSON.stringify(v)} as a number — quote it: "${String(v).padStart(2, '0')}")` : '');

  if (ctx.inCurriculum) {
    if (data.id !== ctx.id) rep.error(R, `id must be "${ctx.id}" (folder ${ctx.slug}); found ${JSON.stringify(data.id)}${quoteHint(data.id)}`);
    if (data.slug !== ctx.slug) rep.error(R, `slug must be "${ctx.slug}" (curriculum.json); found ${JSON.stringify(data.slug)}`);
    if (!isStr(data.title)) rep.error(R, 'title is required');
    else if (data.title.trim() !== ctx.title.trim()) rep.error(R, `title must equal the curriculum title\n      lesson:     ${JSON.stringify(data.title)}\n      curriculum: ${JSON.stringify(ctx.title)}`);
    if (data.phase !== ctx.phase) rep.error(R, `phase must be ${ctx.phase} (the phase that lists lesson ${ctx.id}); found ${JSON.stringify(data.phase)}`);
  } else {
    for (const k of ['id', 'slug', 'title', 'phase']) if (data[k] === undefined) rep.error(R, `${k} is required`);
    rep.note('frontmatter id/slug/title/phase are not compared with curriculum.json (sample lesson)');
  }

  if (!isInt(data.minutes) || data.minutes < LIMITS.minutes[0] || data.minutes > LIMITS.minutes[1]) {
    rep.error(R, `minutes must be an integer between ${LIMITS.minutes[0]} and ${LIMITS.minutes[1]}; found ${JSON.stringify(data.minutes)}`);
  }

  if (!Array.isArray(data.concepts)) rep.error(R, 'concepts must be an array of { name, url }');
  else {
    if (data.concepts.length < LIMITS.concepts) rep.error(R, `concepts needs at least ${LIMITS.concepts} entries; found ${data.concepts.length}`);
    const urls = new Set();
    data.concepts.forEach((c, i) => {
      if (!isObj(c) || !isStr(c.name) || !isStr(c.url)) rep.error(R, `concepts[${i}] must be { name, url } with non-empty strings`);
      else {
        if (!/^https?:\/\//i.test(c.url)) rep.error(R, `concepts[${i}].url must be an http(s) URL; found ${JSON.stringify(c.url)}`);
        if (urls.has(c.url)) rep.warn(R, `concepts[${i}] repeats the URL ${c.url}`);
        urls.add(c.url);
      }
    });
  }

  if (noTask && (data.files === undefined || (Array.isArray(data.files) && data.files.length === 0))) { /* a reading-only lesson touches no files */ }
  else if (!Array.isArray(data.files) || data.files.length < LIMITS.files) rep.error(R, `files must be a non-empty array of paths; found ${JSON.stringify(data.files)}`);
  else data.files.forEach((f, i) => { if (!isStr(f)) rep.error(R, `files[${i}] must be a non-empty string`); });

  if (!Array.isArray(data.prereqs)) rep.error(R, 'prereqs must be an array of lesson ids (may be empty)');
  else {
    data.prereqs.forEach((p, i) => {
      if (typeof p !== 'string') { rep.error(R, `prereqs[${i}] must be a quoted lesson id string${quoteHint(p)}`); return; }
      const target = curriculum.byId.get(p);
      if (!target) rep.error(R, `prereqs[${i}] "${p}" is not a lesson id in curriculum.json`);
      else if (p === ctx.id) rep.error(R, `prereqs[${i}] lists the lesson itself`);
      else if (ctx.inCurriculum && target.index > ctx.index) rep.warn(R, `prereqs[${i}] "${p}" comes AFTER this lesson in curriculum order`);
    });
  }

  if (!isInt(data.figures)) rep.error(R, `figures must be an integer; found ${JSON.stringify(data.figures)}`);
  else if (data.figures !== diagramCount) rep.error(R, `figures: ${data.figures} but the body has ${plural(diagramCount, '```diagram fence')}`);

  if (data.format !== undefined && data.format !== 3) rep.error(R, `format must be 3 (the intuition-first format) or absent; found ${JSON.stringify(data.format)}`);
  if (data.task !== undefined && data.task !== 'none') rep.error(R, `task must be "none" (a reading-only lesson) or absent; found ${JSON.stringify(data.task)}`);
  if (data.task === 'none' && data.format !== 3) rep.error(R, 'task: none is only available in format 3 (add format: 3)');
  if (data.deferred !== undefined) checkDeferred(data.deferred, ctx, curriculum, rep);
  const known = new Set(['id', 'slug', 'title', 'phase', 'minutes', 'concepts', 'files', 'prereqs', 'figures', 'format', 'task', 'deferred']);
  for (const k of Object.keys(data)) if (!known.has(k)) rep.warn(R, `unknown frontmatter field "${k}" (the server ignores it)`);
}

/**
 * The deferral ledger: `deferred: [{ what: "the <relativePath/> line", where: "lesson 07" }]`. Everything a lesson names
 * and parks must be picked up by a real lesson that comes LATER in reading order — or be marked `where: "lookup"`, a
 * detail the reader looks up when needed and no lesson promises to explain.
 */
const LOOKUP_RE = /^look[ -]?up$/i;
function checkDeferred(deferred, ctx, curriculum, rep) {
  const R = 'deferred';
  if (!Array.isArray(deferred)) { rep.error(R, 'deferred must be a list of { what, where: "lesson NN" | "lookup" }'); return; }
  rep.stats.deferred = deferred.length;
  deferred.forEach((d, i) => {
    const w = `deferred[${i}]`;
    if (!isObj(d) || !isStr(d.what)) { rep.error(R, `${w}: needs what (the thing that was named but not explained) and where ("lesson NN" or "lookup")`); return; }
    if (!isStr(d.where) && typeof d.where !== 'number') { rep.error(R, `${w} ("${short(d.what, 40)}"): where is required, e.g. where: "lesson 07" (or "lookup")`); return; }
    // "lookup" = named here, never drilled: the reader asks or looks it up when needed (no lesson owes an explanation)
    if (LOOKUP_RE.test(String(d.where).trim())) { rep.stats.deferredLookup = (rep.stats.deferredLookup ?? 0) + 1; return; }
    const m = /^(?:lessons?\s+)?(\d{1,2})$/i.exec(String(d.where).trim());
    if (!m) { rep.error(R, `${w} ("${short(d.what, 40)}"): where must name ONE lesson as "lesson NN", or be "lookup" for a detail no lesson comes back to; found ${JSON.stringify(d.where)}`); return; }
    const id = m[1].padStart(2, '0');
    const target = curriculum.byId.get(id);
    if (!target) rep.error(R, `${w} ("${short(d.what, 40)}"): lesson ${id} is not in curriculum.json`);
    else if (id === ctx.id) rep.error(R, `${w} ("${short(d.what, 40)}"): parked to this same lesson — explain it here or name the later lesson`);
    else if (ctx.inCurriculum && target.index < ctx.index) rep.error(R, `${w} ("${short(d.what, 40)}"): lesson ${id} comes BEFORE this lesson in reading order, so it cannot pick this up`);
  });
  const whats = deferred.filter((d) => isObj(d) && isStr(d.what)).map((d) => d.what.trim().toLowerCase());
  for (const dup of new Set(whats.filter((x, i) => whats.indexOf(x) !== i))) rep.warn(R, `"${short(dup, 50)}" is listed twice`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 3 — body structure, callouts, word count
// ---------------------------------------------------------------------------------------------------------------------
function checkStructure(scan, rep) {
  const R = 'structure';
  for (const e of scan.errors) rep.error(R, `line ${e.line}: ${e.message}`);
  for (const w of scan.warnings) rep.warn(R, `line ${w.line}: ${w.message}`);

  const h1 = scan.headings.filter((h) => h.depth === 1);
  if (h1.length) rep.warn(R, `H1 heading at line ${h1[0].line} — the course UI shows the title itself; use H2 for sections`);
  for (const h of scan.headings.filter((x) => x.depth === 2 && x.inCallout)) rep.warn(R, `line ${h.line}: H2 "${h.text}" sits inside a callout and is ignored for the section structure`);

  const h2 = scan.headings.filter((h) => h.depth === 2 && !h.inCallout).map((h) => ({ ...h, key: normHeading(h.text) }));
  const found = REQUIRED_H2.map((key) => h2.filter((h) => h.key === key));

  REQUIRED_H2.forEach((key, i) => {
    const hits = found[i];
    if (hits.length === 0) {
      const needle = new RegExp(key.replace(/\s+/g, '\\s+'), 'i');
      const elsewhere = scan.headings.find((h) => (h.depth !== 2 || h.inCallout) && needle.test(h.text)) ?? scan.prose.find((p) => needle.test(p.text));
      const hint = elsewhere ? ` (the phrase appears at line ${elsewhere.line} but not as a top-level "## …" heading)` : '';
      rep.error(R, `missing required H2 "${titleCase(key)}"${hint}`);
    } else if (hits.length > 1) {
      rep.error(R, `H2 "${titleCase(key)}" appears ${hits.length} times (lines ${hits.map((h) => h.line).join(', ')})`);
    }
  });

  // order: each required heading must come after the previous found one
  let prev = null;
  REQUIRED_H2.forEach((key, i) => {
    const h = found[i][0];
    if (!h) return;
    if (prev && h.line < prev.h.line) rep.error(R, `H2 "${titleCase(key)}" (line ${h.line}) must come after "${titleCase(prev.key)}" (line ${prev.h.line})`);
    prev = { key, h };
  });

  // ≥ 1 concept section between "Questions this lesson answers" and "Your task"
  const q = found[1][0];
  const task = found[2][0];
  if (q && task) {
    const concepts = h2.filter((h) => h.line > q.line && h.line < task.line && !REQUIRED_H2.includes(h.key));
    rep.stats.conceptSections = concepts.length;
    if (concepts.length === 0) rep.error(R, 'needs at least one concept section (an H2 between "Questions this lesson answers" and "Your task")');
  }
  rep.stats.h2 = h2.length;
  return { h2, found };
}

/** New-style ("prof-notes") lesson: :::questions first, :::answers, ## Takeaways, Your turns with solutions, traps, Try it. */
function checkNewStyle(scan, bodyLines, firstLineNo, rep) {
  const R = 'structure';
  for (const e of scan.errors) rep.error(R, `line ${e.line}: ${e.message}`);
  for (const w of scan.warnings) rep.warn(R, `line ${w.line}: ${w.message}`);
  const N = NEW_STYLE.items;
  const items = (lines) => lines.filter((l) => ORDERED_ITEM_RE.test(l)).length;
  const of = (kind) => scan.callouts.filter((c) => c.kind === kind);

  const firstIdx = bodyLines.findIndex((l) => l.trim() !== '');
  if (firstIdx === -1 || !/^:::questions[ \t]*$/.test(bodyLines[firstIdx])) rep.error(R, `the body must open with :::questions (first non-blank line is line ${firstLineNo + Math.max(0, firstIdx)}: "${short((bodyLines[firstIdx] ?? '').trim(), 50)}")`);
  const qs = of('questions');
  if (qs.length !== 1) rep.error(R, `exactly one :::questions block is required; found ${qs.length}`);
  for (const q of qs) {
    const n = items(q.lines);
    if (n !== N) rep.error(R, `line ${q.start}: :::questions needs exactly ${N} numbered items ("1. **Short title.** The question."); found ${n}`);
    const untitled = q.lines.filter((l) => ORDERED_ITEM_RE.test(l) && !/^\d+[.)][ \t]+\*\*[^*]+\*\*/.test(l)).length;
    if (untitled) rep.error(R, `line ${q.start}: every question starts with a bold short title ("1. **Short title.** …"); ${untitled} item(s) do not`);
    if (!q.lines.some((l) => /^\*[^*].*\*[ \t]*$/.test(l.trim()))) rep.warn(R, `line ${q.start}: :::questions has no italic teaser line under the three questions`);
  }
  const as = of('answers');
  if (as.length !== 1) rep.error(R, `exactly one :::answers block is required; found ${as.length}`);
  for (const a of as) {
    const n = items(a.lines);
    if (n !== N) rep.error(R, `line ${a.start}: :::answers needs exactly ${N} numbered answers (one per opening question); found ${n}`);
    if (!a.lines.some((l) => /^\*[^*].*\*[ \t]*$/.test(l.trim()))) rep.warn(R, `line ${a.start}: :::answers has no italic one-line moral`);
    if (qs[0] && a.start < qs[0].start) rep.error(R, `line ${a.start}: :::answers must come after :::questions`);
  }

  const h1 = scan.headings.filter((h) => h.depth === 1);
  if (h1.length) rep.warn(R, `H1 heading at line ${h1[0].line} — the course UI shows the title itself; use H2 for sections`);
  const h2 = scan.headings.filter((h) => h.depth === 2 && !h.inCallout).map((h) => ({ ...h, key: normHeading(h.text) }));
  rep.stats.h2 = h2.length;
  const sectionLines = (h) => { const next = scan.headings.find((x) => x.depth <= 2 && !x.inCallout && x.line > h.line); return scan.prose.filter((p) => p.line > h.line && (!next || p.line < next.line)).map((p) => p.text); };

  const tk = h2.filter((h) => h.key === 'takeaways');
  if (tk.length !== 1) rep.error(R, `exactly one "## Takeaways" section is required; found ${tk.length}`);
  else {
    const n = items(sectionLines(tk[0]));
    if (n !== N) rep.error(R, `line ${tk[0].line}: "## Takeaways" needs an ordered list of exactly ${N} items; found ${n}`);
    if (as[0] && tk[0].line < as[0].start) rep.warn(R, `line ${tk[0].line}: "## Takeaways" should come after :::answers (line ${as[0].start})`);
  }
  const sr = h2.filter((h) => h.key === 'suggested reading');
  if (sr.length === 0) rep.warn(R, 'no "## Suggested reading" section (annotated links to the official docs pages used)');
  else if (!sectionLines(sr[0]).some((l) => /https?:\/\//.test(l))) rep.warn(R, `line ${sr[0].line}: "## Suggested reading" has no link`);
  if (!h2.some((h) => h.key === 'your task')) rep.warn(R, 'no "## Your task" section — the build drawer\'s Task tab shows that section');
  else if (of('recipe').length === 0) rep.warn(R, 'the "## Your task" section has no :::recipe');

  const FIXED = new Set(['takeaways', 'suggested reading', 'your task', 'more problems', 'solutions']);
  const sections = h2.filter((h) => !FIXED.has(h.key));
  rep.stats.conceptSections = sections.length;
  if (sections.length === 0) rep.error(R, 'needs at least one section (an H2 whose title is a claim or a problem)');
  for (const h of sections) {
    if (h.key.split(/\s+/).filter(Boolean).length <= 1) rep.warn(R, `line ${h.line}: H2 "${h.text}" is a bare topic label — section titles are claims or problems ("The browser refuses, and it is right to", not "CORS")`);
  }

  const C = 'callouts';
  const yts = of('yourturn');
  if (yts.length < NEW_STYLE.yourturnMin) rep.error(C, `at least ${NEW_STYLE.yourturnMin} :::yourturn exercises are required; found ${yts.length}`);
  for (const y of yts) {
    if (!y.arg) rep.warn(C, `line ${y.start}: :::yourturn has no title`);
    if (!y.sep) rep.error(C, `line ${y.start}: :::yourturn has no line that is exactly "---" separating the question from its solution`);
    else if (y.solutionLines.every((l) => l.trim() === '') && y.solutionFences === 0) rep.error(C, `line ${y.start}: :::yourturn has an empty solution after the "---" line`);
    if (y.lines.every((l) => l.trim() === '') && y.questionFences === 0) rep.error(C, `line ${y.start}: :::yourturn has no question before the "---" line`);
  }
  const traps = of('trap').length + of('gotcha').length;
  if (traps < 1) rep.error(C, 'at least one :::trap (or :::gotcha) is required; found 0');
  for (const t of of('trap')) if (!t.arg) rep.warn(C, `line ${t.start}: :::trap has no title — state the misconception as a correction ("X is not Y")`);
  const tis = of('tryit');
  if (tis.length < 1) rep.error(C, 'at least one :::tryit ("Try it on the running app") is required; found 0');
  for (const t of tis) {
    const text = t.lines.join('\n');
    for (const lead of ['Predict first.', 'Where to look.']) if (!text.includes(`**${lead}**`)) rep.error(C, `line ${t.start}: :::tryit must contain a bold "**${lead}**"`);
  }
  if (of('keyidea').length > 4) rep.error(C, `at most 4 :::keyidea per lesson; found ${of('keyidea').length}`);
  for (const k of ['keyidea', 'worked']) for (const c of of(k)) if (!c.arg) rep.warn(C, `line ${c.start}: :::${k} has no title (new-style boxes carry a title that states their content)`);
  return { h2 };
}

/** Format 3 ("intuition first"): lead paragraph + map, plain sections, Takeaways (3), Suggested reading, Your task unless task: none. */
function checkFormat3(scan, bodyLines, firstLineNo, rep, noTask, diagramSpecs) {
  const R = 'structure';
  for (const e of scan.errors) rep.error(R, `line ${e.line}: ${e.message}`);
  for (const w of scan.warnings) rep.warn(R, `line ${w.line}: ${w.message}`);
  const of = (kind) => scan.callouts.filter((c) => c.kind === kind);
  const items = (lines) => lines.filter((l) => ORDERED_ITEM_RE.test(l)).length;

  for (const k of ['questions', 'answers']) for (const c of of(k)) rep.error(R, `line ${c.start}: :::${k} is not part of format 3 — open with a lead paragraph and the map figure; end with "## Takeaways"`);

  // opening: a paragraph of where the app stands and what this lesson adds, then the standing map, before the first section
  const firstIdx = bodyLines.findIndex((l) => l.trim() !== '');
  const firstLine = firstIdx === -1 ? '' : bodyLines[firstIdx].trim();
  if (firstIdx === -1) rep.error(R, 'the lesson body is empty');
  else if (/^(#|:::|```|~~~|\||[-*+] |\d+[.)] )/.test(firstLine)) rep.error(R, `line ${firstLineNo + firstIdx}: a format-3 lesson opens with a short lead paragraph (where the app stands, what this lesson adds); found "${short(firstLine, 50)}"`);
  const h2all = scan.headings.filter((h) => h.depth === 2 && !h.inCallout);
  const firstH2 = h2all[0]?.line ?? Infinity;
  const mapBeforeFirstSection = diagramSpecs.some((d) => d.spec?.type === 'map' && d.line < firstH2);
  if (!diagramSpecs.some((d) => d.spec?.type === 'map')) rep.warn(R, 'no map figure — every lesson places its subject on the standing map (```diagram {"type":"map","view":…,"highlight":…})');
  else if (!mapBeforeFirstSection) rep.warn(R, 'the map figure should come in the opening, before the first "##" section (lead paragraph, then the map)');

  const h1 = scan.headings.filter((h) => h.depth === 1);
  if (h1.length) rep.warn(R, `H1 heading at line ${h1[0].line} — the course UI shows the title itself; use H2 for sections`);
  const h2 = h2all.map((h) => ({ ...h, key: normHeading(h.text) }));
  rep.stats.h2 = h2.length;
  const sectionLines = (h) => { const next = scan.headings.find((x) => x.depth <= 2 && !x.inCallout && x.line > h.line); return scan.prose.filter((p) => p.line > h.line && (!next || p.line < next.line)).map((p) => p.text); };

  const tk = h2.filter((h) => h.key === 'takeaways');
  if (tk.length !== 1) rep.error(R, `exactly one "## Takeaways" section is required; found ${tk.length}`);
  else { const n = items(sectionLines(tk[0])); if (n !== FORMAT3.items) rep.error(R, `line ${tk[0].line}: "## Takeaways" needs an ordered list of exactly ${FORMAT3.items} items; found ${n}`); }
  const sr = h2.filter((h) => h.key === 'suggested reading');
  if (sr.length !== 1) rep.error(R, `exactly one "## Suggested reading" section is required; found ${sr.length}`);
  else if (!sectionLines(sr[0]).some((l) => /https?:\/\//.test(l))) rep.error(R, `line ${sr[0].line}: "## Suggested reading" has no link (annotated links to the official docs pages used)`);

  const task = h2.filter((h) => h.key === 'your task');
  const recipes = of('recipe');
  if (noTask) {
    if (task.length) rep.error(R, `line ${task[0].line}: the lesson declares task: none but has a "## Your task" section`);
  } else {
    if (task.length !== 1) rep.error(R, `exactly one "## Your task" section is required (or declare task: none in the frontmatter); found ${task.length}`);
    if (recipes.length !== 1) rep.error(R, `"## Your task" needs exactly one :::recipe with the complete steps; found ${recipes.length}`);
    else if (task.length === 1) {
      const next = h2.find((h) => h.line > task[0].line);
      if (recipes[0].start < task[0].line || (next && recipes[0].start > next.line)) rep.error(R, `line ${recipes[0].start}: the :::recipe must sit inside the "## Your task" section (line ${task[0].line})`);
    }
  }
  const structural = new Set(['takeaways', 'suggested reading', 'your task']);
  if (h2.filter((h) => !structural.has(h.key)).length === 0) rep.error(R, 'needs at least one "##" section that explains an idea');

  // boxes: no quotas; the ones that are present must be complete
  const C = 'callouts';
  for (const y of of('yourturn')) {
    if (!y.arg) rep.warn(C, `line ${y.start}: :::yourturn has no title`);
    if (!y.sep) rep.error(C, `line ${y.start}: :::yourturn has no line that is exactly "---" separating the question from its solution`);
    else if (y.solutionLines.every((l) => l.trim() === '') && y.solutionFences === 0) rep.error(C, `line ${y.start}: :::yourturn has an empty solution after the "---" line`);
    if (y.lines.every((l) => l.trim() === '') && y.questionFences === 0) rep.error(C, `line ${y.start}: :::yourturn has no question before the "---" line`);
  }
  for (const t of of('tryit')) {
    const text = t.lines.join('\n');
    for (const lead of ['Predict first.', 'Where to look.']) if (!text.includes(`**${lead}**`)) rep.error(C, `line ${t.start}: :::tryit must contain a bold "**${lead}**"`);
  }
  for (const t of of('trap')) if (!t.arg) rep.warn(C, `line ${t.start}: :::trap has no title — state the misconception as a correction ("X is not Y")`);
  for (const k of ['keyidea', 'worked']) for (const c of of(k)) if (!c.arg) rep.warn(C, `line ${c.start}: :::${k} has no title`);
}

/** Density lint (warnings): paragraphs that introduce too many new terms at once, and sentences that explain flag after flag. */
function lintDensity(bodyLines, firstLineNo, rep) {
  const R = 'density';
  const scan = scanTerms(bodyLines, firstLineNo);
  const dense = denseParagraphs(scan, FORMAT3.newTermsPerParagraph);
  rep.stats.denseParagraphs = dense.length;
  for (const p of dense) rep.warn(R, `line ${p.line}: ${p.count} new terms in one paragraph (more than ${FORMAT3.newTermsPerParagraph} is a defect: one idea at a time, or park the rest): ${p.terms.map((t) => short(t, 28)).join(' · ')}`);
  const runs = scan.flagRuns.filter((r) => r.flags.length >= FORMAT3.flagsPerSentence);
  rep.stats.flagRuns = runs.length;
  for (const r of runs) rep.warn(R, `line ${r.line}: one sentence explains ${r.flags.length} command flags (${r.flags.join(' ')}) — say what the whole command is for and park the flags that are not needed now`);
}

function titleCase(key) {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function checkCallouts(scan, structure, rep, newStyle = false) {
  const R = 'callouts';
  const counts = Object.fromEntries(CALLOUTS.map((k) => [k, 0]));
  for (const c of scan.callouts) {
    if (!CALLOUTS.includes(c.kind)) {
      rep.error(R, `line ${c.start}: unknown callout :::${c.kind} — use one of ${CALLOUTS.join('|')}`);
      continue;
    }
    counts[c.kind]++;
    if (c.kind !== 'yourturn' && c.lines.every((l) => l.trim() === '') && c.fences === 0 && c.questionFences === 0) rep.error(R, `line ${c.start}: :::${c.kind} has an empty body`);
    if (c.kind === 'docs' && !/^https?:\/\/\S+$/i.test(c.arg)) rep.warn(R, `line ${c.start}: :::docs should carry the source URL after a space (:::docs https://…) so the server can render the "source ↗" link`);
  }
  rep.stats.callouts = counts;
  if (newStyle) return;

  const recipes = scan.callouts.filter((c) => c.kind === 'recipe');
  if (recipes.length !== 1) rep.error(R, `exactly one :::recipe is required; found ${recipes.length}${recipes.length ? ` (lines ${recipes.map((c) => c.start).join(', ')})` : ''}`);
  if (counts.keyidea > LIMITS.keyideaMax) rep.error(R, `at most ${LIMITS.keyideaMax} :::keyidea per lesson; found ${counts.keyidea}`);
  if (counts.intuition < 1) rep.error(R, 'at least one :::intuition is required; found 0');
  if (counts.gotcha + counts.trap < 1) rep.error(R, 'at least one :::gotcha (or :::trap) is required; found 0');
  if (counts.docs < 1) rep.error(R, 'at least one :::docs is required; found 0');

  // the recipe belongs to "Your task", and that section says what the learner should observe ("Checked: …" lines)
  const task = structure?.found?.[2]?.[0];
  if (task) {
    const nextH2 = structure.h2.find((h) => h.line > task.line);
    const inSection = (line) => line > task.line && (!nextH2 || line < nextH2.line);
    if (recipes.length === 1 && !inSection(recipes[0].start)) rep.warn(R, `line ${recipes[0].start}: the :::recipe is outside the "Your task" section (line ${task.line})`);
    if (!scan.prose.some((p) => inSection(p.line) && /\bchecked:/i.test(p.text))) rep.warn(R, `the "Your task" section (line ${task.line}) has no "Checked: …" line (lesson template: show the real output the learner should see)`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 4 — diagrams
// ---------------------------------------------------------------------------------------------------------------------
/** Walk every object in a spec (skipping legend[]), calling fn(obj, path). */
function walkObjects(value, fn, p = 'spec') {
  if (Array.isArray(value)) value.forEach((v, i) => walkObjects(v, fn, `${p}[${i}]`));
  else if (isObj(value)) {
    fn(value, p);
    for (const [k, v] of Object.entries(value)) if (k !== 'legend') walkObjects(v, fn, `${p}.${k}`);
  }
}

/** Every "node-like" label in a spec and its sub-specs: boxes nodes, stack layers, tree nodes, timeline rows + segments. */
function collectLabels(spec, where, out = []) {
  if (!isObj(spec)) return out;
  switch (spec.type) {
    case 'boxes': (spec.nodes ?? []).forEach((n, i) => isObj(n) && out.push({ label: n.label, where: `${where}.nodes[${i}]` })); break;
    case 'stack': (spec.layers ?? []).forEach((l, i) => isObj(l) && out.push({ label: l.label, where: `${where}.layers[${i}]` })); break;
    case 'timeline':
      (spec.rows ?? []).forEach((r, i) => {
        if (!isObj(r)) return;
        out.push({ label: r.label, where: `${where}.rows[${i}]` });
        (r.segments ?? []).forEach((s, j) => isObj(s) && s.label !== undefined && out.push({ label: s.label, where: `${where}.rows[${i}].segments[${j}]` }));
      });
      break;
    case 'tree': {
      const walk = (n, w) => {
        if (!isObj(n)) return;
        out.push({ label: n.label, where: w });
        (n.children ?? []).forEach((c, i) => walk(c, `${w}.children[${i}]`));
      };
      walk(spec.root, `${where}.root`);
      break;
    }
    case 'sequence': (spec.actors ?? []).forEach((a, i) => isObj(a) && out.push({ label: a.label, where: `${where}.actors[${i}]` })); break;
    case 'panels': (spec.panels ?? []).forEach((p, i) => isObj(p) && collectLabels(p.spec, `${where}.panels[${i}].spec`, out)); break;
    case 'compare': for (const side of ['left', 'right']) if (isObj(spec[side])) collectLabels(spec[side].spec, `${where}.${side}.spec`, out); break;
    default: break;
  }
  return out;
}

function checkDiagram(spec, idx, kit, rep) {
  const R = 'diagram';
  const fig = isObj(spec) && typeof spec.figure === 'string' ? ` (figure ${spec.figure})` : '';
  const where = `diagram ${idx + 1}${fig}`;
  const err = (m) => rep.error(R, `${where}: ${m}`);
  const warn = (m) => rep.warn(R, `${where}: ${m}`);

  const v = kit.validateDiagram(spec);
  for (const e of v.errors) err(`kit: ${e}`);
  for (const w of v.warnings ?? []) warn(`kit auto-corrected: ${w}`);
  if (!isObj(spec)) return;
  // a map figure is a choice of view/highlight; everything below looks at the boxes figure it stands for
  const source = spec;
  if (spec.type === 'map') { if (!v.ok) return; try { spec = { ...kit.expandMap(spec), type: 'map' }; } catch (e) { err(`map could not be expanded: ${e.message}`); return; } }

  if (typeof spec.figure !== 'string' || !/^\d+\.\d+$/.test(spec.figure)) err(`figure must match N.M (e.g. "3.2"); found ${JSON.stringify(spec.figure)}`);
  if (typeof spec.caption !== 'string' || spec.caption.trim().length < LIMITS.caption) err(`caption must be a full sentence of at least ${LIMITS.caption} characters`);
  else if (!/\.["”’)]*$/.test(spec.caption.trim())) err(`caption must end with a period; found "…${spec.caption.trim().slice(-20)}"`);
  if (typeof spec.look !== 'string' || spec.look.trim().length < LIMITS.look) err(`look must be a short paragraph of at least ${LIMITS.look} characters starting with "Look at"`);
  if (!KIT_TYPES.includes(spec.type)) err(`type must be one of ${KIT_TYPES.join('|')}; found ${JSON.stringify(spec.type)}`);

  if (spec.width !== undefined) {
    if (typeof spec.width !== 'number') err(`width must be a number; found ${JSON.stringify(spec.width)}`);
    else if (spec.width > LIMITS.widthMax) err(`width ${spec.width} exceeds the lesson column (max ${LIMITS.widthMax}; ≤ ${LIMITS.widthOk} recommended)`);
    else if (spec.width > LIMITS.widthOk) warn(`width ${spec.width} is wider than the lesson column (${LIMITS.widthOk}); it is scaled down to fit and its text shrinks`);
  }

  // roles → legend requirement; accents: one per figure, or one per panel / per compare side (the kit enforces the per-panel count)
  let accents = 0;
  const roles = new Set();
  walkObjects(spec, (o, p) => {
    if (o.accent === true || ((/\.(edges|arrows|messages|links)\[\d+\]$/.test(p)) && o.style === 'accent')) accents++;
    if (p !== 'spec' && typeof o.role === 'string' && o.role !== 'neutral') roles.add(o.role);
  });
  if (accents > 1 && spec.type !== 'panels' && spec.type !== 'compare') err(`at most ONE accent element (found ${accents}) — the accent is the one thing being taught`);
  const hasLegend = Array.isArray(spec.legend) && spec.legend.length > 0;
  if (!hasLegend && (roles.size > 0 || accents > 0)) {
    const why = [roles.size ? `role fill${roles.size > 1 ? 's' : ''} ${[...roles].join(', ')}` : '', accents ? 'an accent' : ''].filter(Boolean).join(' and ');
    err(`legend is required because colour carries meaning here (${why})`);
  }
  for (const { label, where: w } of collectLabels(spec, 'spec')) {
    if (typeof label === 'string' && label.length > LIMITS.label) err(`${w}: label is ${label.length} characters (max ${LIMITS.label}): "${short(label, 50)}"`);
  }

  // placeholders inside the figure's text
  walkObjects(spec, (o, p) => {
    for (const [k, val] of Object.entries(o)) {
      if (typeof val === 'string' && PLACEHOLDER_RE.test(val)) err(`${p}.${k} contains a placeholder: "${short(val, 60)}"`);
    }
  });

  // render (only when the kit accepted the spec; otherwise renderDiagram throws the same errors again)
  if (v.ok) {
    try {
      const html = kit.renderDiagram(source, { idPrefix: `v${idx}` });
      const m = /data-width="([\d.]+)"/.exec(html);
      const margin = 16; // the kit adds an 8px margin on each side
      const contentW = m ? Number(m[1]) - margin : NaN;
      const requested = typeof spec.width === 'number' ? spec.width : spec.size === 'compact' ? 300 : 468; // the kit's COMPACT_WIDTH / DEFAULT_WIDTH
      rep.stats.renderedWidths = rep.stats.renderedWidths ?? [];
      rep.stats.renderedWidths.push(Math.round(contentW));
      // content wider than the reading column is scaled down, which shrinks its text
      if (contentW > LIMITS.widthMax + margin) err(`content renders ${Math.round(contentW)}px wide, beyond the ${LIMITS.widthMax}px lesson column (requested width ${requested}) — tighten the layout or shorten labels`);
      else if (contentW > requested + 1) warn(`content renders ${Math.round(contentW)}px wide, ${Math.round(contentW - requested)}px past the requested width ${requested}`);
    } catch (e) {
      err(`renderDiagram threw: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 5 — placeholders
// ---------------------------------------------------------------------------------------------------------------------
function checkPlaceholders(label, lines, rep) {
  let n = 0;
  lines.forEach((text, i) => {
    const m = PLACEHOLDER_RE.exec(text);
    if (m && n++ < 5) rep.error('placeholders', `${label} line ${i + 1}: "${m[0]}" in "${short(text.trim(), 70)}"`);
  });
  if (n > 5) rep.error('placeholders', `${label}: ${n - 5} more placeholder hit(s)`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 6 — quiz.json
// ---------------------------------------------------------------------------------------------------------------------
function checkQuiz(quiz, ctx, rep) {
  const R = 'quiz';
  if (!Array.isArray(quiz)) { rep.error(R, 'quiz.json must be a JSON array of questions'); return; }
  if (quiz.length < LIMITS.quiz[0] || quiz.length > LIMITS.quiz[1]) rep.error(R, `needs ${LIMITS.quiz[0]}–${LIMITS.quiz[1]} questions; found ${quiz.length}`);
  rep.stats.quiz = quiz.length;
  const idRe = new RegExp(`^${ctx.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-q(\\d+)$`);
  const ids = new Set();
  const texts = new Set();
  const ks = [];
  quiz.forEach((q, i) => {
    const w = `question ${i + 1}`;
    if (!isObj(q)) { rep.error(R, `${w} must be an object`); return; }
    const m = isStr(q.id) ? idRe.exec(q.id) : null;
    if (!m) rep.error(R, `${w}: id must look like "${ctx.id}-q${i + 1}"; found ${JSON.stringify(q.id)}`);
    else {
      ks.push(Number(m[1]));
      if (ids.has(q.id)) rep.error(R, `${w}: duplicate id ${q.id}`);
      ids.add(q.id);
    }
    if (!isStr(q.question)) rep.error(R, `${w}: question text is required`);
    else {
      const t = q.question.trim();
      if (t.length < LIMITS.question) rep.error(R, `${w}: question must be at least ${LIMITS.question} characters (write it out in full)`);
      if (!/\?["”’)]*$/.test(t)) rep.error(R, `${w}: question must end with "?"; found "…${t.slice(-25)}"`);
      const key = t.toLowerCase().replace(/\s+/g, ' ');
      if (texts.has(key)) rep.error(R, `${w}: duplicate question text`);
      texts.add(key);
    }
    if (q.multiple === undefined) rep.warn(R, `${w}: add "multiple": false`);
    else if (q.multiple !== false) rep.error(R, `${w}: multiple must be false (single-answer quizzes only)`);
    if (!Array.isArray(q.options)) { rep.error(R, `${w}: options must be an array`); return; }
    if (q.options.length < LIMITS.options[0] || q.options.length > LIMITS.options[1]) rep.error(R, `${w}: needs ${LIMITS.options[0]}–${LIMITS.options[1]} options; found ${q.options.length}`);
    let correct = 0;
    const optTexts = new Set();
    q.options.forEach((o, j) => {
      const ow = `${w} option ${j + 1}`;
      if (!isObj(o)) { rep.error(R, `${ow} must be an object`); return; }
      if (!isStr(o.text)) rep.error(R, `${ow}: text is required`);
      else {
        const k = o.text.trim().toLowerCase();
        if (optTexts.has(k)) rep.warn(R, `${ow}: duplicate option text`);
        optTexts.add(k);
      }
      if (typeof o.correct !== 'boolean') rep.error(R, `${ow}: correct must be a boolean`);
      else if (o.correct) correct++;
      if (!isStr(o.explanation) || o.explanation.trim().length < LIMITS.explanation) rep.error(R, `${ow}: explanation of at least ${LIMITS.explanation} characters is required (every option is explained)`);
    });
    if (correct !== 1) rep.error(R, `${w}: exactly one option must be correct; found ${correct}`);
  });
  if (ks.length === quiz.length && ks.some((k, i) => k !== i + 1)) rep.warn(R, `ids are not numbered 1..${quiz.length} in order (${ks.join(', ')})`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 7 — hints.json
// ---------------------------------------------------------------------------------------------------------------------
function checkHints(raw, rep) {
  const R = 'hints';
  const hints = Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(raw.hints) ? raw.hints : null;
  if (!hints) { rep.error(R, 'hints.json must be an array of { level, text }'); return; }
  if (!Array.isArray(raw)) rep.warn(R, 'prefer a bare array over { "hints": [...] }');
  if (hints.length !== 3) rep.error(R, `exactly 3 hints (levels 1, 2, 3) are required; found ${hints.length}`);
  hints.forEach((h, i) => {
    const w = `hint ${i + 1}`;
    if (!isObj(h)) { rep.error(R, `${w} must be an object`); return; }
    if (h.level !== i + 1) rep.error(R, `${w}: level must be ${i + 1} (levels in order 1, 2, 3); found ${JSON.stringify(h.level)}`);
    if (!isStr(h.text) || h.text.trim().length < LIMITS.hint) rep.error(R, `${w}: text must be at least ${LIMITS.hint} characters`);
  });
  const t1 = hints[0]?.text;
  const t3 = hints[2]?.text;
  if (isStr(t1) && isStr(t3) && t3.trim().length <= t1.trim().length) rep.error(R, `hint 3 (${t3.trim().length} chars) must be longer than hint 1 (${t1.trim().length} chars) — hints are progressive`);
  rep.stats.hints = hints.length;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 8 — checks.json
// ---------------------------------------------------------------------------------------------------------------------
function checkChecks(json, ctx, rep, noTask = false) {
  const R = 'checks';
  if (!isObj(json) || !Array.isArray(json.checks)) { rep.error(R, 'checks.json must be { "checks": [ … ] }'); return; }
  if (json.checks.length < 1 && !noTask) rep.error(R, 'at least one check is required');
  rep.stats.checks = json.checks.length;
  const ids = new Set();
  json.checks.forEach((c, i) => {
    const w = `check ${i + 1}${isStr(c?.id) ? ` (${c.id})` : ''}`;
    if (!isObj(c)) { rep.error(R, `${w} must be an object`); return; }
    if (!isStr(c.id)) rep.error(R, `${w}: id is required`);
    else {
      if (ids.has(c.id)) rep.error(R, `${w}: duplicate id`);
      ids.add(c.id);
      if (!/^[a-z0-9][a-z0-9._-]*$/i.test(c.id)) rep.warn(R, `${w}: id should be a simple slug (letters, digits, - _ .)`);
    }
    if (!isStr(c.title)) rep.error(R, `${w}: title is required`);
    if (typeof c.cwd !== 'string') rep.error(R, `${w}: cwd must be a string relative to the practice root (use "." for the root)`);
    else if (path.isAbsolute(c.cwd) || c.cwd.split(/[\\/]/).includes('..')) rep.error(R, `${w}: cwd must stay inside the practice repo; found ${JSON.stringify(c.cwd)}`);
    if (!isStr(c.cmd)) rep.error(R, `${w}: cmd is required`);
    else {
      for (const m of c.cmd.matchAll(/\$\{?LESSON_DIR\}?\/checks\/([^\s"'`;&|)]+)/g)) {
        const file = path.join(ctx.dir, 'checks', m[1]);
        if (!existsSync(file)) rep.error(R, `${w}: cmd references $LESSON_DIR/checks/${m[1]} but ${rel(file)} does not exist`);
      }
      for (const m of c.cmd.matchAll(/\$\{?LEDGER_ROOT\}?\/([^\s"'`;&|)]+)/g)) {
        const file = path.join(ROOT, m[1]);
        if (!existsSync(file)) rep.warn(R, `${w}: cmd references $LEDGER_ROOT/${m[1]} which does not exist in this checkout`);
      }
    }
    if (!isInt(c.timeoutSec) || c.timeoutSec < LIMITS.timeout[0] || c.timeoutSec > LIMITS.timeout[1]) rep.error(R, `${w}: timeoutSec must be an integer between ${LIMITS.timeout[0]} and ${LIMITS.timeout[1]}; found ${JSON.stringify(c.timeoutSec)}`);
    const known = new Set(['id', 'title', 'cwd', 'cmd', 'timeoutSec']);
    for (const k of Object.keys(c)) if (!known.has(k)) rep.warn(R, `${w}: unknown field "${k}"`);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 9 — frontmatter files vs the answer key (reference@lesson-NN-solution)
// ---------------------------------------------------------------------------------------------------------------------
const treeCache = new Map();
function referenceTree(refDir, tag) {
  const key = `${refDir}@${tag}`;
  if (treeCache.has(key)) return treeCache.get(key);
  let result;
  try {
    const out = execFileSync('git', ['-C', refDir, 'ls-tree', '-r', '--name-only', tag], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    result = { paths: out.split('\n').map((s) => s.trim()).filter(Boolean) };
  } catch (e) {
    result = { error: (e.stderr || e.message || '').toString().trim().split('\n')[0] };
  }
  treeCache.set(key, result);
  return result;
}

/** "[ledger-app] pom.xml (new)" → "pom.xml"; "pom.xml [ledger-app]" → "pom.xml". */
function normaliseFileEntry(s) {
  let e = s.trim();
  e = e.replace(/^\[[^\]]*\]\s*/, '');
  const paren = e.indexOf(' (');
  if (paren > 0) e = e.slice(0, paren);
  e = e.replace(/\s*\[[^\]]*\]\s*$/, '');
  e = e.replace(/^\.\//, '').replace(/^\/+/, '');
  return e.trim();
}

function entryMatches(entry, paths, pathSet) {
  if (!entry) return false;
  if (entry.includes('*')) {
    const re = new RegExp(`(^|/)${entry.split('**').map((part) => part.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);
    return paths.some((p) => re.test(p));
  }
  if (pathSet.has(entry)) return true;
  const suffix = `/${entry}`;
  const dir = entry.endsWith('/') ? entry : `${entry}/`;
  return paths.some((p) => p.endsWith(suffix) || p.startsWith(dir) || p.includes(`/${dir}`));
}

function checkFilesAgainstReference(files, ctx, refDir, rep) {
  const R = 'files';
  if (!Array.isArray(files) || !files.every(isStr)) return; // already reported by the frontmatter rule
  if (!ctx.inCurriculum) { rep.note('files are not checked against the answer key (sample lesson has no lesson-NN-solution tag)'); return; }
  if (!refDir || !existsSync(path.join(refDir, '.git'))) { rep.warn(R, `answer key not found at ${refDir ?? '(none)'} — files were not checked against lesson-${ctx.id}-solution`); return; }
  const tag = `lesson-${ctx.id}-solution`;
  const tree = referenceTree(refDir, tag);
  if (tree.error) { rep.warn(R, `cannot read ${tag} in ${rel(refDir)} (${tree.error}) — files not checked`); return; }
  const set = new Set(tree.paths);
  let misses = 0;
  for (const raw of files) {
    const entry = normaliseFileEntry(raw);
    if (!entryMatches(entry, tree.paths, set)) {
      misses++;
      rep.error(R, `"${raw}" is not in reference@${tag} (no path ends with "${entry}")`);
    }
  }
  rep.stats.filesChecked = files.length - misses;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rule 10 — links
// ---------------------------------------------------------------------------------------------------------------------
function extractUrls(text) {
  const out = [];
  for (const m of text.matchAll(URL_RE)) {
    let u = m[0];
    // trailing punctuation / emphasis that belongs to the sentence, and unbalanced closing parens
    u = u.replace(/[.,;:!?*_]+$/, '');
    while (u.endsWith(')') && (u.match(/\(/g) ?? []).length < (u.match(/\)/g) ?? []).length) u = u.slice(0, -1);
    out.push(u);
  }
  return out;
}

function classifyUrl(u) {
  let parsed;
  try {
    parsed = new URL(u);
  } catch {
    return { skip: 'unparseable' };
  }
  if (SKIP_HOST_RE.test(parsed.host)) return { skip: `host ${parsed.host}` };
  if (/[<>{}]|\bNN\b|…/.test(u)) return { skip: 'placeholder-looking URL' };
  return { url: `${parsed.origin}${parsed.pathname}${parsed.search}` }; // fragment dropped for the request + de-dup
}

function loadLinkCache() {
  try {
    const data = JSON.parse(readText(PATHS.linkCache));
    return isObj(data) && isObj(data.entries) ? data.entries : {};
  } catch {
    return {};
  }
}

function saveLinkCache(entries) {
  try {
    mkdirSync(PATHS.state, { recursive: true });
    writeFileSync(PATHS.linkCache, `${JSON.stringify({ version: 1, entries }, null, 1)}\n`);
  } catch (e) {
    process.stderr.write(`validate-content: could not write ${PATHS.linkCache}: ${e.message}\n`);
  }
}

async function fetchOnce(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LIMITS.linkTimeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' },
    });
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return { status: res.status, finalUrl: res.url || url };
  } catch (e) {
    const cause = e?.cause?.code ?? e?.cause?.message;
    return { error: e?.name === 'AbortError' ? `timeout after ${LIMITS.linkTimeoutMs / 1000}s` : cause ?? e?.message ?? String(e) };
  } finally {
    clearTimeout(timer);
  }
}

function verdictOf(r) {
  if (r.error) return 'fail';
  if (r.status >= 200 && r.status < 400) return 'ok';
  if (r.status === 404 || r.status === 410) return 'fail';
  return 'warn'; // 403/429 (bot walls, rate limits), 401/405, 5xx…
}

/** @param {Map<string, Set<string>>} usage url → lesson ids */
async function checkLinks(usage, opts) {
  const cache = opts.refreshLinks ? {} : loadLinkCache();
  const now = Date.now();
  const results = new Map();
  const todo = [];
  for (const url of usage.keys()) {
    const c = cache[url];
    const ttl = c?.verdict === 'ok' ? LIMITS.linkOkTtlMs : LIMITS.linkBadTtlMs;
    if (c && typeof c.at === 'number' && now - c.at < ttl) results.set(url, { ...c, cached: true });
    else todo.push(url);
  }
  const progress = process.stderr.isTTY && !opts.json;
  if (progress) process.stderr.write(`links: ${usage.size} unique URLs, ${results.size} from cache, requesting ${todo.length} (concurrency ${LIMITS.linkConcurrency}, ${LIMITS.linkTimeoutMs / 1000}s timeout)…\n`);
  let done = 0;
  const it = todo[Symbol.iterator]();
  await Promise.all(
    Array.from({ length: Math.min(LIMITS.linkConcurrency, todo.length) }, async () => {
      for (let n = it.next(); !n.done; n = it.next()) {
        const url = n.value;
        let r = await fetchOnce(url);
        if (r.error || r.status === 429 || r.status >= 500) {
          await sleep(1500);
          r = await fetchOnce(url);
        }
        const entry = { verdict: verdictOf(r), status: r.status ?? null, error: r.error ?? null, finalUrl: r.finalUrl ?? null, at: Date.now() };
        results.set(url, entry);
        cache[url] = entry;
        done++;
        if (progress) process.stderr.write(`\rlinks: ${done}/${todo.length}`);
      }
    }),
  );
  if (progress && todo.length) process.stderr.write('\n');
  saveLinkCache(cache);
  return results;
}

// ---------------------------------------------------------------------------------------------------------------------
// One lesson
// ---------------------------------------------------------------------------------------------------------------------
function validateLesson(ctx, curriculum, kit, opts, refDir, linkUsage) {
  const rep = new Report(ctx);
  const lessonFile = path.join(ctx.dir, 'lesson.md');
  if (!existsSync(lessonFile)) {
    rep.status = 'not-written';
    if (opts.requireAll) rep.error('files', `${path.relative(ROOT, lessonFile)} does not exist (--require-all)`);
    return rep;
  }

  // a reading-only lesson (frontmatter `task: none`) has nothing to build: quiz, hints and checks are optional there
  const noTask = /^task:\s*["']?none["']?\s*$/m.test((/^---\r?\n([\s\S]*?)\r?\n---/.exec(readText(lessonFile)) ?? [])[1] ?? '');
  rep.stats.task = noTask ? 'none' : 'yes';

  // 1. files
  const json = {};
  for (const name of ['quiz.json', 'hints.json', 'checks.json']) {
    const file = path.join(ctx.dir, name);
    if (!existsSync(file)) { if (!noTask) rep.error('files', `${name} is missing`); continue; }
    const r = readJsonFile(file);
    if (r.error) rep.error('files', `${name}: ${r.error}`);
    json[name] = r;
  }

  // frontmatter + body split (same file the server reads with gray-matter)
  const raw = readText(lessonFile);
  const lines = raw.split(/\r?\n/);
  let data = {};
  let fmLines = [];
  let bodyStart = 0; // index of the first body line
  if (lines[0]?.trim() === '---') {
    const close = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (close === -1) rep.error('frontmatter', 'the --- frontmatter block is never closed');
    else {
      fmLines = lines.slice(1, close);
      bodyStart = close + 1;
      try {
        data = matter(raw).data ?? {};
      } catch (e) {
        rep.error('frontmatter', `YAML does not parse: ${e.message.split('\n')[0]}`);
      }
    }
  } else {
    rep.error('frontmatter', 'lesson.md must start with a --- YAML frontmatter block');
  }
  if (raw.includes('\r\n')) rep.warn('files', 'lesson.md has CRLF line endings');

  // 3. body
  const scan = scanMarkdown(lines.slice(bodyStart), bodyStart + 1);
  const diagrams = scan.fences.filter((f) => f.lang === 'diagram');
  rep.stats.diagrams = diagrams.length;
  rep.stats.codeFences = scan.fences.length - diagrams.length;

  // 2. frontmatter
  if (isObj(data)) checkFrontmatter(data, ctx, curriculum, rep, diagrams.length, noTask);

  const format3 = isObj(data) && data.format === 3;
  const newStyle = !format3 && scan.callouts.some((c) => c.kind === 'questions');
  rep.stats.style = format3 ? 'format 3' : newStyle ? 'prof-notes' : 'old';
  let words = countWords(scan.prose);
  rep.stats.words = words;
  if (format3) {
    // the recipe is a list of steps to follow, not explanation to read: "## Your task" (up to the next "##") is counted
    // on its own and left out of the split limit
    const h2 = scan.headings.filter((h) => h.depth <= 2 && !h.inCallout);
    const task = h2.find((h) => h.depth === 2 && normHeading(h.text) === 'your task');
    const taskEnd = task ? h2.find((h) => h.line > task.line)?.line ?? Infinity : 0;
    const taskWords = task ? countWords(scan.prose.filter((p) => p.line >= task.line && p.line < taskEnd)) : 0;
    rep.stats.totalWords = words;
    rep.stats.taskWords = taskWords;
    words -= taskWords;
    rep.stats.words = words;
    const diagramSpecs = diagrams.map((f) => { try { return { line: f.start, spec: JSON.parse(f.code.join('\n')) }; } catch { return { line: f.start, spec: undefined }; } });
    checkFormat3(scan, lines.slice(bodyStart), bodyStart + 1, rep, noTask, diagramSpecs);
    checkCallouts(scan, null, rep, true);
    if (words < FORMAT3.wordsFloor) rep.error('structure', `prose word count ${words} is below the sanity floor of ${FORMAT3.wordsFloor}`);
    else if (words > FORMAT3.wordsSplit) rep.warn('structure', `prose word count ${words} (not counting the ${taskWords} words of "Your task") is above ${FORMAT3.wordsSplit}: consider splitting the lesson in two (CLAUDE.md "INTUITION FIRST": split rather than compress)`);
    lintDensity(lines.slice(bodyStart), bodyStart + 1, rep);
  } else if (newStyle) {
    checkNewStyle(scan, lines.slice(bodyStart), bodyStart + 1, rep);
    checkCallouts(scan, null, rep, true);
    const [lo, hi] = NEW_STYLE.words;
    if (words < lo || words > hi) rep.error('structure', `prose word count ${words} is outside ${lo}–${hi} (code fences, diagram JSON, frontmatter and Your-turn solutions excluded)`);
    if (diagrams.length < NEW_STYLE.figuresWarn) rep.warn('diagram', `${plural(diagrams.length, 'figure')} — a lesson should have at least ${NEW_STYLE.figuresWarn} and typically 5–8 (CLAUDE.md "DIAGRAM DENSITY")`);
  } else {
    rep.warn('structure', 'old style — pending prof-notes rewrite');
    const structure = checkStructure(scan, rep);
    checkCallouts(scan, structure, rep, false);
    if (words < LIMITS.words[0] || words > LIMITS.words[1]) rep.error('structure', `prose word count ${words} is outside ${LIMITS.words[0]}–${LIMITS.words[1]} (code fences, diagram JSON and frontmatter excluded)`);
  }

  // 4. diagrams
  diagrams.forEach((f, i) => {
    let spec;
    try {
      spec = JSON.parse(f.code.join('\n'));
    } catch (e) {
      rep.error('diagram', `diagram ${i + 1} (line ${f.start}): JSON could not be parsed: ${e.message}`);
      return;
    }
    checkDiagram(spec, i, kit, rep);
  });
  // figure numbers are per lesson: "N.M" with N = the lesson number, M = 1, 2, 3… in reading order
  const figNos = diagrams.map((f) => { try { return JSON.parse(f.code.join('\n')).figure; } catch { return undefined; } }).filter((x) => typeof x === 'string' && /^\d+\.\d+$/.test(x));
  const lessonNo = /^\d+$/.test(ctx.id) ? Number(ctx.id) : 0;
  const figIssue = (m) => (newStyle || format3 ? rep.error('diagram', m) : rep.warn('diagram', m));
  const dupFig = [...new Set(figNos.filter((f, i) => figNos.indexOf(f) !== i))];
  if (dupFig.length) figIssue(`figure number${dupFig.length > 1 ? 's' : ''} ${dupFig.join(', ')} used more than once in this lesson`);
  const wrongLesson = figNos.filter((f) => Number(f.split('.')[0]) !== lessonNo);
  if (wrongLesson.length) figIssue(`figure numbers must start with the lesson number (${lessonNo}.M); found ${wrongLesson.join(', ')}`);
  const outOfOrder = figNos.filter((f, i) => i > 0 && Number(f.split('.')[1]) <= Number(figNos[i - 1].split('.')[1]));
  if (outOfOrder.length) figIssue(`figure numbers must increase in reading order; out of order: ${outOfOrder.join(', ')}`);

  // 5. placeholders — lesson.md outside code fences (frontmatter included), quiz.json, hints.json
  const proseLineNos = new Set([...scan.prose, ...scan.solutionProse].map((p) => p.line));
  checkPlaceholders('lesson.md', lines.map((l, i) => (i < bodyStart || proseLineNos.has(i + 1) ? l : '')), rep);
  for (const name of ['quiz.json', 'hints.json']) if (json[name]?.raw) checkPlaceholders(name, json[name].raw.split('\n'), rep);

  // 6–8. JSON files
  if (json['quiz.json']?.data !== undefined) checkQuiz(json['quiz.json'].data, ctx, rep);
  if (json['hints.json']?.data !== undefined) checkHints(json['hints.json'].data, rep);
  if (json['checks.json']?.data !== undefined) checkChecks(json['checks.json'].data, ctx, rep, noTask);

  // 9. files vs answer key
  if (isObj(data) && !noTask) checkFilesAgainstReference(data.files, ctx, refDir, rep);

  // 10. links — collected here, requested once for all lessons
  const sources = [fmLines.join('\n'), scan.prose.map((p) => p.text).join('\n'), scan.solutionProse.map((p) => p.text).join('\n'), scan.callouts.map((c) => c.arg).join('\n'), json['quiz.json']?.raw ?? '', json['hints.json']?.raw ?? ''];
  const urls = new Set();
  const skipped = [];
  for (const u of extractUrls(sources.join('\n'))) {
    const c = classifyUrl(u);
    if (c.skip) skipped.push(`${u} (${c.skip})`);
    else urls.add(c.url);
  }
  rep.stats.links = urls.size;
  rep.stats.linksSkipped = [...new Set(skipped)];
  for (const u of urls) {
    if (!linkUsage.has(u)) linkUsage.set(u, new Set());
    linkUsage.get(u).add(ctx.id);
  }

  rep.status = rep.errors.length ? 'fail' : 'pass';
  return rep;
}

// ---------------------------------------------------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------------------------------------------------
const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => (colour ? `\u001b[${code}m${s}\u001b[0m` : s);
const green = (s) => paint(32, s);
const red = (s) => paint(31, s);
const yellow = (s) => paint(33, s);
const dim = (s) => paint(2, s);

function printHuman(reports, linkResults, linkUsage, opts, refDir) {
  const out = [];
  const written = reports.filter((r) => r.status !== 'not-written');
  const notWritten = reports.filter((r) => r.status === 'not-written');
  out.push(`Ledger content validator — ${plural(reports.length, 'lesson')} selected, ${written.length} written, ${notWritten.length} not written yet${opts.skipLinks ? ' · links skipped' : ''}`);
  out.push(dim(`answer key: ${refDir ? rel(refDir) : '(none)'} · content: ${rel(PATHS.content)}`));
  out.push('');

  for (const r of reports) {
    if (r.status === 'not-written') {
      out.push(`${dim('·')} ${r.id} ${r.slug} ${dim('— not written yet')}${r.errors.length ? red(' (counted as a failure: --require-all)') : ''}`);
      continue;
    }
    const mark = r.errors.length ? red('✘') : green('✔');
    const counts = `${r.errors.length ? red(plural(r.errors.length, 'error')) : dim('0 errors')}, ${r.warnings.length ? yellow(plural(r.warnings.length, 'warning')) : dim('0 warnings')}`;
    const s = r.stats;
    const stats = dim(`words ${s.words ?? '?'}${s.taskWords !== undefined ? ` + task ${s.taskWords}` : ''} · diagrams ${s.diagrams ?? '?'} · quiz ${s.quiz ?? '-'} · hints ${s.hints ?? '-'} · checks ${s.checks ?? '-'} · files ${s.filesChecked ?? '-'} · links ${s.links ?? 0}`);
    out.push(`${mark} ${r.id} ${r.slug} — ${counts}  ${stats}`);
  }

  const detailed = reports.filter((r) => r.errors.length || r.warnings.length || r.notes.length);
  if (detailed.length) {
    out.push('');
    out.push('Details');
    for (const r of detailed) {
      out.push(`${r.errors.length ? red('✘') : green('✔')} ${r.id} ${r.slug}`);
      for (const e of r.errors) out.push(`    ${red('error')} [${e.rule}] ${e.message}`);
      for (const w of r.warnings) out.push(`    ${yellow('warn ')} [${w.rule}] ${w.message}`);
      for (const n of r.notes) out.push(`    ${dim('note ')} ${n}`);
    }
  }

  if (linkResults) {
    const bad = [...linkResults.entries()].filter(([, v]) => v.verdict !== 'ok').sort((a, b) => a[0].localeCompare(b[0]));
    out.push('');
    out.push(`Links: ${linkResults.size} unique URLs checked, ${linkResults.size - bad.length} ok, ${bad.filter(([, v]) => v.verdict === 'fail').length} failed, ${bad.filter(([, v]) => v.verdict === 'warn').length} warnings`);
    if (bad.length) {
      const rows = bad.map(([u, v]) => [v.verdict === 'fail' ? red('FAIL') : yellow('WARN'), v.error ? v.error : String(v.status), [...(linkUsage.get(u) ?? [])].join(','), u]);
      const w1 = Math.max(6, ...rows.map((r) => r[1].length));
      const w2 = Math.max(7, ...rows.map((r) => r[2].length));
      out.push(`  ${'result'.padEnd(4)}  ${'status'.padEnd(w1)}  ${'lessons'.padEnd(w2)}  url`);
      for (const r of rows) out.push(`  ${r[0]}  ${r[1].padEnd(w1)}  ${r[2].padEnd(w2)}  ${r[3]}`);
    }
  }

  const failed = reports.filter((r) => r.errors.length);
  const passed = written.filter((r) => !r.errors.length);
  const warnings = reports.reduce((n, r) => n + r.warnings.length, 0);
  out.push('');
  const summary = `Summary: ${passed.length} passed, ${failed.length} failed, ${notWritten.length} not written yet, ${plural(warnings, 'warning')}.`;
  out.push(failed.length ? red(summary) : green(summary));
  process.stdout.write(`${out.join('\n')}\n`);
}

function printJson(reports, linkResults, linkUsage, opts, refDir) {
  const links = linkResults
    ? [...linkResults.entries()].map(([url, v]) => ({ url, verdict: v.verdict, status: v.status, error: v.error, finalUrl: v.finalUrl, cached: !!v.cached, lessons: [...(linkUsage.get(url) ?? [])] }))
    : null;
  const result = {
    ok: reports.every((r) => r.errors.length === 0),
    root: ROOT,
    reference: refDir,
    options: { skipLinks: opts.skipLinks, requireAll: opts.requireAll },
    counts: {
      selected: reports.length,
      passed: reports.filter((r) => r.status === 'pass').length,
      failed: reports.filter((r) => r.errors.length > 0).length,
      notWritten: reports.filter((r) => r.status === 'not-written').length,
      warnings: reports.reduce((n, r) => n + r.warnings.length, 0),
    },
    lessons: reports.map((r) => ({ id: r.id, slug: r.slug, dir: rel(r.dir), status: r.status, errors: r.errors, warnings: r.warnings, notes: r.notes, stats: r.stats })),
    links,
  };
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------------------------------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (opts.content) {
    PATHS.content = path.resolve(opts.content);
    PATHS.lessons = path.join(PATHS.content, 'lessons');
    PATHS.sample = path.join(PATHS.content, '_sample');
    PATHS.curriculum = path.join(PATHS.content, 'curriculum.json');
    SAMPLE_CTX.dir = PATHS.sample;
  }
  const curriculum = loadCurriculum();
  const refDir = opts.reference ? path.resolve(opts.reference) : PATHS.reference;

  let targets;
  if (opts.lessons.length) {
    targets = opts.lessons.map((id) => {
      if (id === 'sample') return SAMPLE_CTX;
      const ctx = curriculum.byId.get(id);
      if (!ctx) fatal(`lesson "${id}" is not in curriculum.json (known: ${[...curriculum.byId.keys()].join(', ')}, sample)`);
      return ctx;
    });
  } else {
    targets = curriculum.order;
  }

  const kit = await loadKit();
  // the standing map: lessons draw it with ```diagram {"type":"map",…}; its content lives in one shared file
  const mapFile = path.join(PATHS.content, '_shared', 'map.json');
  const sharedProblems = [];
  if (existsSync(mapFile)) {
    const m = readJsonFile(mapFile);
    if (m.error) sharedProblems.push(`${rel(mapFile)}: ${m.error}`);
    else {
      kit.registerMap(m.data, curriculum.order.map((c) => c.id));
      const r = kit.validateMapData(m.data, kit.validateDiagram);
      for (const e of r.errors) sharedProblems.push(`${rel(mapFile)}: ${e}`);
      for (const view of Object.values(m.data?.views ?? {})) for (const n of view.nodes ?? []) for (const l of n.lessons ?? []) if (!curriculum.byId.has(l)) sharedProblems.push(`${rel(mapFile)}: part "${n.id}" lists lesson ${l}, which is not in curriculum.json`);
      for (const view of Object.values(m.data?.views ?? {})) for (const e of view.edges ?? []) for (const l of e.lessons ?? []) if (!curriculum.byId.has(l)) sharedProblems.push(`${rel(mapFile)}: arrow ${e.from} → ${e.to} lists lesson ${l}, which is not in curriculum.json`);
    }
  } else kit.registerMap(undefined, curriculum.order.map((c) => c.id));
  const linkUsage = new Map();
  const reports = targets.map((ctx) => validateLesson(ctx, curriculum, kit, opts, refDir, linkUsage));

  let linkResults = null;
  if (!opts.skipLinks && linkUsage.size) {
    linkResults = await checkLinks(linkUsage, opts);
    for (const [url, v] of linkResults) {
      if (v.verdict === 'ok') continue;
      const what = v.error ? v.error : `HTTP ${v.status}`;
      for (const id of linkUsage.get(url) ?? []) {
        const rep = reports.find((r) => r.id === id);
        if (!rep) continue;
        if (v.verdict === 'fail') rep.error('links', `${url} → ${what}`);
        else rep.warn('links', `${url} → ${what}${v.status === 403 || v.status === 429 ? ' (bot wall / rate limit — verify by hand)' : ''}`);
      }
    }
    for (const r of reports) if (r.status === 'pass' && r.errors.length) r.status = 'fail';
  }

  if (opts.json) printJson(reports, linkResults, linkUsage, opts, refDir);
  else {
    printHuman(reports, linkResults, linkUsage, opts, refDir);
    if (sharedProblems.length) process.stdout.write(`\n✘ shared map (course/content/_shared/map.json)\n${[...new Set(sharedProblems)].map((x) => `    ${x}`).join('\n')}\n`);
    // README.md and ARCHITECTURE.md carry lesson counts and the lesson tables generated from curriculum.json: say so
    // when they have fallen behind (a note, not a failure: the lessons themselves are fine)
    if (!opts.content && !opts.lessons?.length) {
      try { execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'sync-docs.mjs'), '--check'], { stdio: 'pipe' }); }
      catch { process.stdout.write('\n! README.md / ARCHITECTURE.md are behind curriculum.json (lesson counts, lesson tables) — run: node scripts/sync-docs.mjs\n'); }
    }
  }
  return reports.some((r) => r.errors.length) || sharedProblems.length ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    process.stderr.write(`validate-content: ${e?.stack ?? e}\n`);
    process.exit(2);
  },
);
