#!/usr/bin/env node
// Lesson PDFs in both themes, from the print layout the helper server serves at /print/lesson/NN (see course/server/src/print.ts).
//
//   npm run pdf                         regenerate the PDFs of lessons whose content or layout changed (both themes)
//   npm run pdf -- --all                regenerate everything
//   npm run pdf -- --lesson 13,41       only these lessons            --theme light|dark|both (default both)
//   npm run pdf -- --solutions end|inline|none   where "Your turn" solutions go (default: a Solutions section at the end)
//   npm run pdf -- --combined           also build pdf/<theme>/ledger-course.pdf (cover, contents, every lesson, bookmarks)
//   npm run pdf -- --check              verify only: every lesson has a PDF per theme, pages > 0, nothing wider than the
//                                       page, dark corners are rgb(0,0,0), and no PDF is older than its lesson's content
//   npm run pdf -- --preview DIR [--lesson NN] [--pages 1,2,5]   also write PNGs of those pages (to look at the layout)
//
// Output: pdf/light/OO-lesson-NN-slug.pdf and pdf/dark/… where OO is the READING order (lesson 43 comes 9th, after 08),
// pdf/manifest.json (what each PDF was built from) and pdf/README.md. The tool starts its own helper server on a spare
// port with a scratch state folder (default settings, no highlights, no progress, no IDE) and stops it at the end.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const arg = (name, def) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; };
const OUT = path.resolve(ROOT, arg('out', 'pdf'));
const THEMES = arg('theme', 'both') === 'both' ? ['light', 'dark'] : [arg('theme', 'both')];
const SOLUTIONS = arg('solutions', 'end');
const ONLY = arg('lesson') ? arg('lesson').split(',').map((s) => s.trim().padStart(2, '0')) : undefined;
const CHECK = flag('check');
const PREVIEW = arg('preview');
const PAGES = arg('pages') ? arg('pages').split(',').map(Number) : [1];
/** Bump when the tool itself changes what a PDF looks like (forces regeneration). */
const TOOL_VERSION = 1;
if (!['light', 'dark'].includes(THEMES[0]) || !['end', 'inline', 'none'].includes(SOLUTIONS)) { console.error('Usage: npm run pdf -- [--lesson NN,…] [--theme light|dark|both] [--solutions end|inline|none] [--combined] [--all] [--check]'); process.exit(2); }

const PDF_OPTIONS = { printBackground: true, preferCSSPageSize: true, outline: true, tagged: true };
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const fileName = (l) => `${String(l.order).padStart(2, '0')}-lesson-${l.id}-${l.slug.replace(new RegExp(`^${l.id}-`), '')}.pdf`;

// ------------------------------------------------------------------ own helper server
async function freePort() { return new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); }); }
async function startServer() {
  const port = await freePort();
  const state = mkdtempSync(path.join(os.tmpdir(), 'ledger-pdf-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(ROOT, 'course', 'server', 'src', 'main.ts')], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, LEDGER_PORT: String(port), LEDGER_NO_IDE: '1', LEDGER_NO_PRACTICE: '1', LEDGER_NO_OPEN: '1', LEDGER_STATE_DIR: state, LEDGER_PRACTICE_DIR: path.join(state, 'no-practice') },
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error(`the helper server exited:\n${log.split('\n').slice(-15).join('\n')}`);
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
    if (i === 149) throw new Error('the helper server did not start within 30 s');
  }
  const stop = async () => {
    if (child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([new Promise((r) => child.once('exit', r)), new Promise((r) => setTimeout(r, 5000))]); if (child.exitCode === null) child.kill('SIGKILL'); }
    rmSync(state, { recursive: true, force: true });
  };
  return { base, stop };
}

// ------------------------------------------------------------------ reading PDFs (pdf.js): page count, where an id landed
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
async function openPdf(data) { return pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0, useSystemFonts: true, isEvalSupported: false }).promise; }
async function pagesOf(data, ids) {
  const doc = await openPdf(data);
  const map = {};
  for (const id of ids) {
    try {
      const dest = await doc.getDestination(id);
      if (dest) map[id] = (await doc.getPageIndex(dest[0])) + 1;
    } catch { /* not a destination */ }
  }
  const n = doc.numPages;
  await doc.destroy();
  return { pages: n, map };
}

// ------------------------------------------------------------------ rasterising a page (pdf.js inside Chromium): corner colours, previews
async function rasterizer(browser) {
  const page = await browser.newPage();
  const lib = path.join(ROOT, 'node_modules', 'pdfjs-dist', 'build');
  let current;
  await page.route('http://pdf.local/**', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><canvas id="c"></canvas><script type="module">
      import * as lib from './pdf.mjs'; lib.GlobalWorkerOptions.workerSrc = './pdf.worker.mjs';
      window.render = async (n, scale) => {
        const doc = await lib.getDocument({ url: './file.pdf?' + Date.now(), verbosity: 0 }).promise;
        const pg = await doc.getPage(Math.min(n, doc.numPages)); const vp = pg.getViewport({ scale });
        const c = document.getElementById('c'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        const ctx = c.getContext('2d'); await pg.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
        const px = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
        const w = c.width, h = c.height, m = 3;
        const out = { pages: doc.numPages, w, h, corners: [px(m, m), px(w - 1 - m, m), px(m, h - 1 - m), px(w - 1 - m, h - 1 - m)], edges: [px(w >> 1, m), px(w >> 1, h - 1 - m), px(m, h >> 1), px(w - 1 - m, h >> 1)] };
        await doc.destroy(); return out;
      };
      window.ready = true;</script>` });
    if (u.pathname === '/file.pdf') return route.fulfill({ contentType: 'application/pdf', body: readFileSync(current) });
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(path.join(lib, path.basename(u.pathname))) });
  });
  await page.goto('http://pdf.local/');
  await page.waitForFunction(() => window.ready === true);
  return {
    async render(file, n, scale = 0.5) { current = file; return page.evaluate(([nn, s]) => window.render(nn, s), [n, scale]); },
    async png(file, n, out, scale = 1.4) { current = file; await page.evaluate(([nn, s]) => window.render(nn, s), [n, scale]); await page.locator('#c').screenshot({ path: out }); },
    close: () => page.close(),
  };
}

// ------------------------------------------------------------------ main
const manifestFile = path.join(OUT, 'manifest.json');
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : { lessons: {}, book: {} };
manifest.lessons ??= {}; manifest.book ??= {};
const server = await startServer();
const browser = await chromium.launch();
const problems = [];
let made = 0, skipped = 0;
try {
  const info = await fetch(`${server.base}/api/print/lessons`).then((r) => r.json());
  const lessons = info.lessons.filter((l) => l.available && (!ONLY || ONLY.includes(l.id)));
  if (ONLY) for (const id of ONLY) if (!lessons.some((l) => l.id === id)) problems.push(`lesson ${id}: not in the curriculum or not written yet`);
  const ctx = await browser.newContext({ viewport: { width: 680, height: 971 }, deviceScaleFactor: 1 });
  const raster = await rasterizer(browser);
  const html = (l, theme) => fetch(`${server.base}/print/lesson/${l.id}?theme=${theme}&solutions=${SOLUTIONS}`).then((r) => r.text());
  const open = async (url) => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__printReady === true);
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  const cornerProblems = (r, theme, what) => {
    const want = theme === 'dark' ? 0 : 255;
    const bad = [...r.corners, ...r.edges].filter((c) => c.some((v) => Math.abs(v - want) > 1));
    return bad.length ? [`${what}: the page edge is rgb(${bad[0].join(', ')}), expected rgb(${want}, ${want}, ${want})`] : [];
  };

  // file names follow the reading order; drop PDFs whose lesson moved or disappeared
  if (!CHECK && !ONLY) {
    const all = info.lessons.filter((l) => l.available);
    for (const theme of ['light', 'dark']) {
      const dir = path.join(OUT, theme);
      if (!existsSync(dir)) continue;
      const keep = new Set([...all.map(fileName), 'ledger-course.pdf']);
      for (const f of readdirSync(dir)) if (f.endsWith('.pdf') && !keep.has(f)) { rmSync(path.join(dir, f)); console.log(`  removed ${theme}/${f} (no longer a lesson at that place in the reading order)`); }
    }
    for (const id of Object.keys(manifest.lessons)) if (!all.some((l) => l.id === id)) delete manifest.lessons[id];
  }

  for (const l of lessons) {
    const name = fileName(l);
    const pages = {};
    const sources = {};
    for (const theme of THEMES) sources[theme] = await html(l, theme);
    const hash = sha(`${TOOL_VERSION}|${SOLUTIONS}|${THEMES.map((t) => sources[t]).join('|')}`);
    const entry = manifest.lessons[l.id];
    const files = THEMES.map((t) => path.join(OUT, t, name));
    const fresh = entry && entry.file === name && THEMES.every((t) => entry.hash?.[t] === sha(`${TOOL_VERSION}|${SOLUTIONS}|${sources[t]}`)) && files.every((f) => existsSync(f));

    if (CHECK) {
      const before = problems.length;
      for (const theme of THEMES) {
        const file = path.join(OUT, theme, name);
        if (!existsSync(file)) { problems.push(`lesson ${l.id}: no ${theme} PDF (${path.relative(ROOT, file)})`); continue; }
        const n = (await pagesOf(readFileSync(file), [])).pages;
        if (!(n > 0)) problems.push(`lesson ${l.id}: ${theme} PDF has no pages`);
        if (entry?.hash?.[theme] !== sha(`${TOOL_VERSION}|${SOLUTIONS}|${sources[theme]}`)) problems.push(`lesson ${l.id}: the ${theme} PDF is older than the lesson's content or layout (run npm run pdf)`);
        if (statSync(file).mtimeMs + 1000 < statSync(path.join(l.dir, 'lesson.md')).mtimeMs && entry?.hash?.[theme] !== sha(`${TOOL_VERSION}|${SOLUTIONS}|${sources[theme]}`)) problems.push(`lesson ${l.id}: lesson.md was modified after the ${theme} PDF was written`);
        for (const pg of [1, Math.max(1, n)]) problems.push(...cornerProblems(await raster.render(file, pg), theme, `lesson ${l.id} ${theme} page ${pg}`));
      }
      const page = await open(`${server.base}/print/lesson/${l.id}?theme=light&solutions=${SOLUTIONS}`);
      for (const o of await page.evaluate(() => window.__overflow())) problems.push(`lesson ${l.id}: ${o}`);
      await page.close();
      console.log(`${problems.length === before ? '✔' : '✘'} lesson ${l.id}`);
      continue;
    }

    if (fresh && !flag('all')) { skipped++; }
    else {
      // the layout is the same in both themes: page numbers are measured once, on the first theme
      let map;
      for (const theme of THEMES) {
        const page = await open(`${server.base}/print/lesson/${l.id}?theme=${theme}&solutions=${SOLUTIONS}`);
        for (const o of await page.evaluate(() => window.__overflow())) problems.push(`lesson ${l.id}: ${o}`);
        if (!map) {
          const ids = await page.evaluate(() => window.__pageTargets());
          map = ids.length ? (await pagesOf(await page.pdf(PDF_OPTIONS), ids)).map : {};
          const missing = ids.filter((id) => !map[id]);
          if (missing.length) problems.push(`lesson ${l.id}: no page number found for ${missing.slice(0, 3).join(', ')}`);
        }
        await page.evaluate((m) => window.__setPages(m), map);
        const file = path.join(OUT, theme, name);
        mkdirSync(path.dirname(file), { recursive: true });
        const data = await page.pdf(PDF_OPTIONS);
        writeFileSync(file, data);
        const check = await pagesOf(data, Object.keys(map));
        for (const [id, p] of Object.entries(map)) if (check.map[id] !== p) problems.push(`lesson ${l.id} (${theme}): "${id}" moved from page ${p} to ${check.map[id]} after the page numbers were filled in`);
        pages[theme] = check.pages;
        problems.push(...cornerProblems(await raster.render(file, 1), theme, `lesson ${l.id} ${theme} page 1`));
        await page.close();
      }
      manifest.lessons[l.id] = { ...(entry ?? {}), file: name, order: l.order, title: l.title, pages: pages[THEMES[0]], solutions: SOLUTIONS, hash: { ...(entry?.hash ?? {}), ...Object.fromEntries(THEMES.map((t) => [t, sha(`${TOOL_VERSION}|${SOLUTIONS}|${sources[t]}`)])) }, bytes: { ...(entry?.bytes ?? {}), ...Object.fromEntries(THEMES.map((t) => [t, statSync(path.join(OUT, t, name)).size])) } };
      made++;
      console.log(`✔ lesson ${l.id}  ${name}  ${pages[THEMES[0]]} pages  ${THEMES.map((t) => `${t} ${kb(statSync(path.join(OUT, t, name)).size)}`).join(' · ')}`);
    }
    if (PREVIEW) { mkdirSync(PREVIEW, { recursive: true }); for (const theme of THEMES) for (const pg of PAGES) await raster.png(path.join(OUT, theme, name), pg, path.join(PREVIEW, `${l.id}-${theme}-p${String(pg).padStart(2, '0')}.png`)); }
  }

  // ---- the combined book
  if (flag('combined') || (CHECK && THEMES.some((t) => existsSync(path.join(OUT, t, 'ledger-course.pdf'))))) {
    const commit = (() => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } })();
    const url = (theme) => `${server.base}/print/book?theme=${theme}&solutions=${SOLUTIONS}`;
    const sources = {};
    for (const theme of THEMES) sources[theme] = sha(`${TOOL_VERSION}|${SOLUTIONS}|${await fetch(url(theme)).then((r) => r.text())}`);
    if (CHECK) {
      for (const theme of THEMES) {
        const file = path.join(OUT, theme, 'ledger-course.pdf');
        if (!existsSync(file)) { problems.push(`combined: no ${theme} PDF`); continue; }
        if (manifest.book?.hash?.[theme] !== sources[theme]) problems.push(`combined: the ${theme} PDF is older than the course content (run npm run pdf -- --combined)`);
        for (const pg of [1, 3]) problems.push(...cornerProblems(await raster.render(file, pg), theme, `combined ${theme} page ${pg}`));
      }
      console.log('✔ combined checked');
    } else if (!flag('all') && !ONLY && THEMES.every((t) => manifest.book?.hash?.[t] === sources[t] && existsSync(path.join(OUT, t, 'ledger-course.pdf')))) {
      console.log('· combined PDFs are up to date');
    } else {
      let map; const bytes = {}; let n = 0;
      const date = new Date().toISOString().slice(0, 10);
      for (const theme of THEMES) {
        const page = await open(`${url(theme)}&date=${date}&commit=${commit}`);
        page.setDefaultTimeout(600000);
        if (!map) { const ids = await page.evaluate(() => window.__pageTargets()); map = (await pagesOf(await page.pdf({ ...PDF_OPTIONS, outline: false, tagged: false }), ids)).map; }
        await page.evaluate((m) => window.__setPages(m), map);
        const file = path.join(OUT, theme, 'ledger-course.pdf');
        mkdirSync(path.dirname(file), { recursive: true });
        const data = await page.pdf(PDF_OPTIONS);
        writeFileSync(file, data);
        n = (await pagesOf(data, [])).pages; bytes[theme] = data.length;
        problems.push(...cornerProblems(await raster.render(file, 1), theme, `combined ${theme} page 1`));
        await page.close();
        console.log(`✔ combined ${theme}  ${n} pages  ${kb(data.length)}`);
      }
      manifest.book = { pages: n, hash: { ...(manifest.book?.hash ?? {}), ...sources }, bytes: { ...(manifest.book?.bytes ?? {}), ...bytes } };
    }
  }
  if (PREVIEW && flag('combined')) { mkdirSync(PREVIEW, { recursive: true }); for (const theme of THEMES) for (const pg of PAGES) if (existsSync(path.join(OUT, theme, 'ledger-course.pdf'))) await raster.png(path.join(OUT, theme, 'ledger-course.pdf'), pg, path.join(PREVIEW, `book-${theme}-p${String(pg).padStart(4, '0')}.png`)); }
  await raster.close();

  if (!CHECK) {
    mkdirSync(OUT, { recursive: true });
    manifest.generated = new Date().toISOString().slice(0, 10);
    try { manifest.commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { /* not a repo */ }
    const ordered = Object.fromEntries(Object.entries(manifest.lessons).sort((a, b) => a[1].order - b[1].order));
    manifest.lessons = ordered;
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    const rows = Object.entries(ordered).map(([id, e]) => `| ${e.order} | ${id} | ${e.title.replace(/\|/g, '\\|')} | ${e.pages} | [light](light/${e.file}) ${e.bytes?.light ? kb(e.bytes.light) : ''} | [dark](dark/${e.file}) ${e.bytes?.dark ? kb(e.bytes.dark) : ''} |`);
    const total = (t) => kb(Object.values(ordered).reduce((s, e) => s + (e.bytes?.[t] ?? 0), 0));
    const book = ['light', 'dark'].filter((t) => existsSync(path.join(OUT, t, 'ledger-course.pdf')));
    writeFileSync(path.join(OUT, 'README.md'), `# Lesson PDFs

Every lesson of the Ledger course as a PDF, in two editions: \`light/\` (white page, ink text) and \`dark/\` (true black, for OLED screens; the page is #000000 edge to edge).

Generated ${manifest.generated} from course commit \`${manifest.commit ?? 'unknown'}\` by \`npm run pdf\` (do not edit by hand).

- **File names** are \`OO-lesson-NN-slug.pdf\`: \`OO\` is the place in the READING order, \`NN\` the lesson number. They differ where the course reads out of numeric order (lesson 43 is 9th, after lesson 08; lesson 44 follows 39), so the files sort the way the course is read.
- **Layout:** A4, text is real text (selectable, searchable), figures are vector. Each lesson has the lesson itself, then *Solutions* (every "Your turn" solution; the exercise says which page), then the quiz, then the quiz's answer key on a new page. Hints are not printed.
${book.length ? `- **Whole course in one file:** ${book.map((t) => `[${t}/ledger-course.pdf](${t}/ledger-course.pdf) (${manifest.book.pages} pages, ${kb(manifest.book.bytes[t])})`).join(' · ')}, with a cover, contents by phase and PDF bookmarks.\n` : ''}
## Regenerating

\`\`\`
npm run pdf                    # only lessons whose content or layout changed, both themes
npm run pdf -- --all           # everything
npm run pdf -- --lesson 13     # one lesson          --theme light|dark|both
npm run pdf -- --combined      # also the whole-course PDFs
npm run pdf -- --solutions inline|end|none   # where the Your-turn solutions go (default: end)
npm run pdf -- --check         # verify: a PDF per lesson and theme, nothing wider than the page, dark pages black to the edge, nothing stale
\`\`\`

## Lessons (${Object.keys(ordered).length}; light ${total('light')}, dark ${total('dark')})

| Order | Lesson | Title | Pages | Light | Dark |
|---|---|---|---|---|---|
${rows.join('\n')}
`);
  }
} finally {
  await browser.close();
  await server.stop();
}
if (!CHECK) console.log(`\n${made} lesson${made === 1 ? '' : 's'} generated, ${skipped} already up to date. Output: ${path.relative(ROOT, OUT)}/`);
if (problems.length) { console.log(`\n${CHECK ? 'Check failed' : 'Problems'}:`); for (const p of [...new Set(problems)]) console.log(' -', p); process.exitCode = 1; } else if (CHECK) console.log('\nAll PDFs are present, current, inside the page and (dark) black to the edge.');
