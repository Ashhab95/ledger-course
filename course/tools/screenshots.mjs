#!/usr/bin/env node
// Capture the course UI into screenshots/ in BOTH themes at the two target viewports (2560×1440 and 1512×982):
// dashboard, architecture map, a new-style lesson (sample blocks + a real lesson), figures, the Task tab, checks
// passing/failing, quiz, solution diff, the check-against-the-solution verdicts and the revealed diff, the Settings page
// and the embedded IDE. It also ASSERTS the OLED contract in dark mode: computed rgb(0, 0, 0) for body, rail, sidebar,
// main column, cards, code blocks and the IDE panes.
//
//   node course/tools/screenshots.mjs [--base http://localhost:4300] [--out screenshots] [--real 17] [--compare 01]
//   node course/tools/screenshots.mjs --quick [--base …] [--real 17] [--reading 00]
//
// --quick retakes only the dashboard, the architecture map and the reading pages of one format-3 lesson and of the
// reading-only lesson (both themes, both target viewports, plus the OLED assertions for them). It needs no IDE and no
// practice repo, runs nothing, seeds the progress file like the full pass, and leaves every other PNG in place — for
// use against a second instance (LEDGER_PORT=4320 LEDGER_STATE_DIR=<tmp> LEDGER_NO_IDE=1 npm run server).
//
// The server must be running. Progress is seeded for the pass and restored afterwards (.course-state/progress.json).
import { chromium } from 'playwright';
import { runPaneChecks } from './pane-drag-check.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:4300');
const REAL = arg('real', '20');
const COMPARE = arg('compare', '01');
const QUICK = process.argv.includes('--quick');
const READING = arg('reading', '00');
const OUT = path.resolve(ROOT, arg('out', 'screenshots'));
// the same folders the server under test uses (LEDGER_PRACTICE_DIR / LEDGER_STATE_DIR / LEDGER_IDE_PORT), so a pass can run
// against a scratch practice repo and state folder without touching the learner's
const PRACTICE = path.resolve(ROOT, arg('practice', process.env.LEDGER_PRACTICE_DIR ?? 'practice'));
const PROGRESS = path.join(process.env.LEDGER_STATE_DIR ? path.resolve(process.env.LEDGER_STATE_DIR) : path.join(ROOT, '.course-state'), 'progress.json');
const IDE_PORT = process.env.LEDGER_IDE_PORT ?? '4310';
const SIZES = [[2560, 1440], [1512, 982]];
const THEMES = ['dark', 'light'];
mkdirSync(OUT, { recursive: true });
if (!QUICK) for (const f of readdirSync(OUT)) if (f.endsWith('.png')) unlinkSync(path.join(OUT, f)); // never leave shots of an older design behind
// names from the prof-notes format that the format-3 pass no longer produces
for (const f of readdirSync(OUT)) if (/^lesson-\d+-answers-takeaways-/.test(f)) unlinkSync(path.join(OUT, f));

const markerFiles = ['exists.txt', 'also-exists.txt'].map((f) => path.join(PRACTICE, f));
const setMarkers = (present) => { for (const f of markerFiles) { if (present) writeFileSync(f, 'created by the screenshot pass\n'); else if (existsSync(f)) unlinkSync(f); } };

// seeded progress: 01–09 passed (two after revealing the solution), 10 in progress; the compare lesson has a failing last check
const realProgress = existsSync(PROGRESS) ? readFileSync(PROGRESS, 'utf8') : undefined;
function seed() {
  const at = '2026-12-01T10:00:00.000Z';
  const lessons = {};
  for (const id of ['02', '03', '04', '05', '06', '07', '08', '09']) lessons[id] = { status: 'passed', hintsUsed: 0, startedAt: at, passedAt: at, lastCheck: { at, passed: 3, total: 3 }, ...(id === '04' || id === '07' ? { revealedAt: at } : {}) };
  lessons['10'] = { status: 'started', hintsUsed: 1, startedAt: at };
  lessons[COMPARE] = { status: 'started', hintsUsed: 0, startedAt: at, lastCheck: { at, passed: 1, total: 3 } };
  mkdirSync(path.dirname(PROGRESS), { recursive: true });
  writeFileSync(PROGRESS, JSON.stringify({ currentLesson: '10', firstRunDone: true, lessons }, null, 2));
}

const browser = await chromium.launch();
const problems = [];
const assertions = [];

async function newPage(theme, [w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { localStorage.setItem('ledger-course.drawer', 'true'); localStorage.setItem('ledger-course.split', '50'); localStorage.removeItem('ledger-course.sheet-full'); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${theme}/${w}: pageerror ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes(`:${IDE_PORT}/`)) problems.push(`${theme}/${w}: HTTP ${r.status()} ${r.url()}`); });
  // the embedded code-server logs its own cancellations when a page navigates away: only the course app's errors count
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text()) && !(m.location()?.url ?? '').includes(`:${IDE_PORT}/`) && !m.text().includes(`:${IDE_PORT}/`)) problems.push(`${theme}/${w}: console ${m.text()}`); });
  return { ctx, page };
}

const url = (p, theme, extra = '') => `${BASE}${p}?theme=${theme}${extra}`;
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const scrollTo = async (page, selector, offset = 24) => {
  await page.evaluate(([s, o]) => { const el = document.querySelector(s); const pane = document.querySelector('.pane--lesson'); if (el && pane) pane.scrollTo({ top: pane.scrollTop + el.getBoundingClientRect().top - pane.getBoundingClientRect().top - o, behavior: 'instant' }); }, [selector, offset]);
  await settle(page, 350);
};
const dismissToasts = async (page) => { await page.evaluate(() => document.querySelectorAll('app-toasts .toast button').forEach((b) => b.click())); await settle(page, 150); };

async function openLesson(page, id, theme, pane, waitIde = false) {
  await page.goto(url(`/lesson/${id}`, theme, `&pane=${pane}`), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('app-lesson-article .lesson-body', { timeout: 30000 });
  if (waitIde) { try { await page.frameLocator('iframe.ide').locator('.monaco-workbench').waitFor({ timeout: 30000 }); await settle(page, 3000); } catch { await settle(page, 1500); } }
  else await settle(page, 700);
}

/** Effective background: the first non-transparent background walking up from the element. */
async function assertBlack(page, tag, targets) {
  const got = await page.evaluate((list) => list.map(([name, sel]) => {
    let el = document.querySelector(sel);
    if (!el) return [name, null];
    while (el) { const bg = getComputedStyle(el).backgroundColor; if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return [name, bg]; el = el.parentElement; }
    return [name, 'transparent (nothing painted)'];
  }), targets);
  for (const [name, bg] of got) {
    const ok = bg === 'rgb(0, 0, 0)';
    assertions.push(`${ok ? 'ok  ' : 'FAIL'} ${tag}: ${name} background = ${bg ?? 'element not found'}`);
    if (!ok) problems.push(`${tag}: ${name} background is ${bg ?? 'missing'}, expected rgb(0, 0, 0)`);
  }
}

/** The reading pages of the real format-3 lesson (and, when it exists, of the reading-only lesson): the same shots in the full and the quick pass. */
async function lessonReadingShots(page, theme, tag, shot) {
  await openLesson(page, REAL, theme, 'toc');
  await shot(page, `lesson-${REAL}-top`);
  if (theme === 'dark') await assertBlack(page, tag, [['lesson column', '.pane--lesson'], ['lesson header card', '.lesson__head'], ['side pane (On this page)', '.pane--side'], ['code block', '.lesson-body .code-block:not(.code-block--terminal)'], ['code block header', '.lesson-body .code-block:not(.code-block--terminal) .code-block__bar']]);
  await scrollTo(page, '.lesson-body .dk-figure');
  await shot(page, `lesson-${REAL}-figure`);
  await scrollTo(page, '.lesson-body .callout--worked');
  await shot(page, `lesson-${REAL}-boxes`);
  await scrollTo(page, '.lesson-body #takeaways');
  await shot(page, `lesson-${REAL}-takeaways-parked`);
  // a reading-only lesson: no Build tab, no "Check my work", "Mark as read" instead
  const reading = await fetch(`${BASE}/api/lessons/${READING}?track=0`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (reading && reading.hasTask === false) {
    await openLesson(page, READING, theme, 'toc');
    await shot(page, `lesson-${READING}-reading-only`);
    if (theme === 'dark') await assertBlack(page, tag, [['reading-only lesson column', '.pane--lesson']]);
  }
}

async function ideColours(page, tag, theme) {
  const frame = page.frames().find((f) => f.url().includes(`:${IDE_PORT}`));
  if (!frame) { problems.push(`${tag}: IDE iframe not found`); return; }
  try {
    const c = await frame.evaluate(() => {
      const bg = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).backgroundColor : null; };
      return { sidebar: bg('.monaco-workbench .part.sidebar'), activity: bg('.monaco-workbench .part.activitybar'), editor: bg('.monaco-workbench .part.editor > .content') ?? bg('.monaco-editor-background'), status: bg('.monaco-workbench .part.statusbar') };
    });
    for (const [k, v] of Object.entries(c)) {
      if (theme === 'dark') {
        const ok = v === 'rgb(0, 0, 0)';
        assertions.push(`${ok ? 'ok  ' : 'FAIL'} ${tag}: IDE ${k} background = ${v ?? 'element not found'}`);
        if (!ok) problems.push(`${tag}: IDE ${k} background is ${v}, expected rgb(0, 0, 0)`);
      } else {
        const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(v ?? '');
        const light = !!m && Math.min(+m[1], +m[2], +m[3]) >= 200;
        if (k === 'editor' || k === 'sidebar') { assertions.push(`${light ? 'ok  ' : 'FAIL'} ${tag}: IDE ${k} follows the light theme = ${v}`); if (!light) problems.push(`${tag}: IDE ${k} is ${v} in the light theme`); }
      }
    }
  } catch (e) { problems.push(`${tag}: could not read IDE colours (${e.message})`); }
}

async function runChecks(page) {
  const drawer = page.locator('app-build-drawer');
  await drawer.getByRole('button', { name: /Check my work/ }).first().click();
  await drawer.locator('.summary').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  await drawer.locator('.summary').waitFor({ state: 'visible', timeout: 90000 });
  await settle(page, 500);
  await dismissToasts(page);
}

if (QUICK) {
  try {
    seed();
    for (const theme of THEMES) for (const size of SIZES) {
      const tag = `${theme}-${size[0]}`;
      const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}-${tag}.png`) });
      const { ctx, page } = await newPage(theme, size);
      await page.goto(url('/', theme), { waitUntil: 'networkidle' });
      await page.waitForSelector('.phase-grid', { timeout: 30000 });
      await settle(page, 700);
      await shot(page, 'dashboard');
      if (theme === 'dark') await assertBlack(page, tag, [['body', 'body'], ['rail', 'app-rail .rail'], ['sidebar', 'app-sidebar .side'], ['main column', '.shell__main'], ['card', '.phase.card'], ['stats card', '.hero__stats']]);
      await page.evaluate(() => document.querySelector('.map')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await settle(page, 400);
      await shot(page, 'dashboard-map');
      await lessonReadingShots(page, theme, tag, shot);
      await ctx.close();
      console.log(`  ${tag}: dashboard, dashboard-map, lesson ${REAL} (top, figure, boxes, takeaways + parked), lesson ${READING}`);
    }
  } finally {
    if (realProgress !== undefined) writeFileSync(PROGRESS, realProgress); else if (existsSync(PROGRESS)) unlinkSync(PROGRESS);
    await browser.close();
  }
  console.log('\nOLED / theme assertions:');
  for (const a of assertions) console.log(' ', a);
  console.log(`\nSaved to ${OUT} (quick pass: the other screenshots were left as they were)`);
  if (problems.length) { console.log('\nProblems:'); for (const p of [...new Set(problems)]) console.log(' -', p); }
  process.exit(problems.length ? 1 : 0);
}

try {
  seed();
  for (const theme of THEMES) {
    // pages opened with ?theme= do not touch the shared IDE theme, so set it for this pass explicitly
    await fetch(`${BASE}/api/ide/theme`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ theme }) });
    for (const size of SIZES) {
      const tag = `${theme}-${size[0]}`;
      const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}-${tag}.png`) });
      const { ctx, page } = await newPage(theme, size);

      // ---- dashboard + architecture map
      await page.goto(url('/', theme), { waitUntil: 'networkidle' });
      await page.waitForSelector('.phase-grid', { timeout: 30000 });
      await settle(page, 700);
      await shot(page, 'dashboard');
      if (theme === 'dark') await assertBlack(page, tag, [['body', 'body'], ['rail', 'app-rail .rail'], ['sidebar', 'app-sidebar .side'], ['main column', '.shell__main'], ['card', '.phase.card'], ['stats card', '.hero__stats']]);
      await page.locator('.map').scrollIntoViewIfNeeded();
      await page.evaluate(() => document.querySelector('.map')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await settle(page, 400);
      await shot(page, 'dashboard-map');

      // ---- settings
      await page.goto(url('/settings', theme), { waitUntil: 'networkidle' });
      await page.waitForSelector('app-settings-page .preview__frame');
      await settle(page);
      await shot(page, 'settings');
      if (theme === 'dark') await assertBlack(page, tag, [['settings page', 'app-settings-page .page'], ['settings card', 'app-settings-page .group'], ['settings preview', 'app-settings-page .preview__frame']]);

      // ---- a real format-3 lesson, IDE closed: header + lead + the standing map, a figure, boxes, takeaways + "Parked for later"
      await lessonReadingShots(page, theme, tag, shot);

      // ---- the Maven lifecycle timeline (the figure that was clipped with a scrollbar in the old layout; it moved from
      //      lesson 01 to lesson 02, figure 2.4, in the prof-notes rewrite), IDE closed and open
      for (const pane of ['toc', 'ide']) {
        await openLesson(page, '02', theme, pane);
        const sel = (await page.locator('.lesson-body .dk-figure[data-figure="2.4"]').count()) ? '.lesson-body .dk-figure[data-figure="2.4"]' : '.lesson-body .dk-figure--timeline';
        if (await page.locator(sel).count()) { await scrollTo(page, sel); await shot(page, `lifecycle-timeline-${pane === 'ide' ? 'ide-open' : 'ide-closed'}`); }
      }

      // ---- the sample lesson: every new block (IDE closed), your-turn solution opened
      await openLesson(page, 'sample', theme, 'toc');
      await scrollTo(page, '#the-boxes-from-the-professors-notes');
      await shot(page, 'sample-blocks-1');
      await scrollTo(page, '.lesson-body .callout--yourturn');
      await page.locator('.lesson-body .callout--yourturn summary').first().click();
      await settle(page, 300);
      await shot(page, 'sample-blocks-2-yourturn-open');
      await scrollTo(page, '.lesson-body .callout--tryit');
      await shot(page, 'sample-blocks-3-figures');
      await scrollTo(page, '.lesson-body .dk-figure--sequence');
      await shot(page, 'sample-sequence-figure');
      if (theme === 'dark') await assertBlack(page, tag, [['terminal block', '.lesson-body .code-block--terminal'], ['answers panel', '.lesson-body .answers']]);

      // ---- manual highlighting: popover on a fresh selection, highlights in the text, the note editor, the right-pane list
      await fetch(`${BASE}/api/lessons/sample/highlights?confirm=true`, { method: 'DELETE' });
      await openLesson(page, 'sample', theme, 'toc');
      await page.evaluate(() => localStorage.removeItem('ledger-course.highlights.sample'));
      const select = (a, z) => page.evaluate(([from, to]) => new Promise((res) => {
        const root = document.querySelector('app-lesson-article .lesson-body');
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let s, e;
        for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.parentElement.closest('pre, svg')) continue; const i = n.data.indexOf(from); if (!s && i >= 0) s = [n, i]; const j = n.data.indexOf(to); if (s && j >= 0) { e = [n, j + to.length]; break; } }
        s[0].parentElement.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = document.createRange(); r.setStart(s[0], s[1]); r.setEnd(e[0], e[1]); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
        setTimeout(() => { root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); res(g.toString()); }, 200);
      }), [a, z]);
      await select('does not call', 'at once'); await page.locator('.hl-pop .swatch--blue').click(); await settle(page, 300);
      await select('copies the whole', 'buffer included'); await page.locator('.hl-pop .swatch--pink').click(); await settle(page, 300);
      await select('Our first version', 'exactly that'); await page.locator('.hl-pop .swatch--green').click(); await settle(page, 300);
      await select('always returns the', 'descriptor 3');
      await page.waitForSelector('.hl-pop'); await settle(page, 400);
      await shot(page, 'highlight-popover');
      await page.locator('.hl-pop .swatch--yellow').click(); await settle(page, 600);
      await page.locator('mark.hl--yellow').first().click(); await page.waitForSelector('.hl-pop');
      await page.getByRole('button', { name: 'Add note' }).click(); await page.fill('#hl-note', 'Lowest free entry: the same rule as dup().'); await settle(page, 300);
      await shot(page, 'highlight-note');
      await page.getByRole('button', { name: 'Save note' }).click(); await settle(page, 700);
      await page.evaluate(() => document.querySelector('.hln')?.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await settle(page, 300);
      await shot(page, 'highlights-list');
      if (theme === 'dark') await assertBlack(page, tag, [['highlight popover host (lesson column)', '.pane--lesson'], ['highlights list', '.hln']]);
      await page.goto(url('/settings', theme), { waitUntil: 'networkidle' });
      await page.evaluate(() => [...document.querySelectorAll('legend')].find((l) => l.textContent.includes('Highlights'))?.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await settle(page, 400);
      await shot(page, 'settings-highlights');
      await fetch(`${BASE}/api/lessons/sample/highlights?confirm=true`, { method: 'DELETE' });

      // ---- IDE pane open: lesson beside the editor, Task tab, checks passing/failing, solution diff
      setMarkers(true);
      await openLesson(page, 'sample', theme, 'ide', true);
      await ideColours(page, tag, theme);
      await page.locator('app-build-drawer').getByRole('tab', { name: 'Task' }).click();
      await settle(page, 300);
      await shot(page, 'ide-task-tab');
      await page.locator('.side-bar').getByRole('button', { name: 'Build sheet' }).click();
      await settle(page, 500);
      await scrollTo(page, '.lesson-body .dk-figure[data-figure="0.4"]');
      await shot(page, 'ide-pane');
      await page.locator('.side-bar').getByRole('button', { name: 'Build sheet' }).click();
      await settle(page, 400);
      await runChecks(page);
      await shot(page, 'checks-passing');
      setMarkers(false);
      await runChecks(page);
      await shot(page, 'checks-failing');
      await page.locator('app-build-drawer').getByRole('tab', { name: 'Solution' }).click();
      await page.getByRole('button', { name: /Show solution diff/ }).click();
      await page.locator('.diff-file').first().waitFor({ timeout: 20000 });
      await settle(page, 500);
      await dismissToasts(page);
      await shot(page, 'diff');

      // ---- quiz (build tools docked, no IDE)
      await openLesson(page, 'sample', theme, 'build');
      const quiz = page.locator('app-quiz');
      const questions = await quiz.locator('.q').count();
      for (let i = 0; i < questions; i++) await quiz.locator('.q').nth(i).locator('.opt').nth(i === 1 ? 0 : 2).click();
      await quiz.getByRole('button', { name: 'Check answers' }).click();
      await quiz.locator('.score').waitFor({ timeout: 15000 });
      await scrollTo(page, 'app-quiz', 16);
      await dismissToasts(page);
      await shot(page, 'quiz');

      // ---- text that talks about markup must show its tags (lesson 01: quiz question 1 and hint 2 name <parent> and <relativePath/>)
      await openLesson(page, '01', theme, 'build');
      const q1 = (await page.locator('app-quiz .q').first().locator('.q__text').innerText()).replace(/\s+/g, ' ');
      const tagOk = q1.includes('<relativePath/>') && q1.includes('<parent>');
      assertions.push(`${tagOk ? 'ok  ' : 'FAIL'} ${tag}: lesson 01 quiz question 1 shows <relativePath/> and <parent>`);
      if (!tagOk) problems.push(`${tag}: lesson 01 quiz question 1 lost its tags: "${q1.slice(0, 140)}"`);
      const quizTags = await page.locator('app-quiz code').count();
      await page.locator('app-build-drawer').getByRole('tab', { name: /Hints/ }).click();
      for (let i = 0; i < 2; i++) { await page.locator('app-build-drawer').getByRole('button', { name: /Reveal hint/ }).click(); await settle(page, 400); }
      const hint = (await page.locator('app-build-drawer .hint').nth(1).innerText()).replace(/\s+/g, ' ');
      const hintOk = hint.includes('<parent>') && hint.includes('<relativePath/>');
      assertions.push(`${hintOk ? 'ok  ' : 'FAIL'} ${tag}: lesson 01 hint 2 shows <parent> and <relativePath/> (${quizTags} code spans in the quiz)`);
      if (!hintOk) problems.push(`${tag}: lesson 01 hint 2 lost its tags: "${hint.slice(0, 160)}"`);
      await scrollTo(page, 'app-quiz', 16);
      await shot(page, 'quiz-tags-and-hints');
      seed(); // forget the revealed hints

      // ---- check against the solution: verdict list (no solution code), then the deliberate reveal
      await openLesson(page, COMPARE, theme, 'build');
      const drawer = page.locator('app-build-drawer');
      await drawer.getByRole('tab', { name: /Checks/ }).click();
      await drawer.getByRole('button', { name: 'Compare files only' }).click();
      await drawer.locator('.verdicts').waitFor({ timeout: 30000 });
      await settle(page, 400);
      await shot(page, 'compare-verdicts');
      await drawer.getByRole('button', { name: /Reveal solution|Show the solution/ }).first().click();
      const confirm = page.getByRole('alertdialog');
      await confirm.waitFor({ timeout: 4000 }).catch(() => {});
      if (await confirm.count()) { await settle(page, 300); await shot(page, 'compare-reveal-confirm'); await confirm.getByRole('button', { name: 'Reveal solution' }).click(); }
      await drawer.locator('.rfile').first().waitFor({ timeout: 30000 });
      await settle(page, 600);
      await dismissToasts(page);
      await shot(page, 'compare-revealed-diff');
      if (theme === 'dark') await assertBlack(page, tag, [['build pane', 'app-build-drawer'], ['diff', 'app-build-drawer .diff-file']]);
      seed(); // forget the reveal so the next pass shows the confirmation again

      await ctx.close();
      console.log(`✔ ${tag}`);
    }
  }
  // 1280×800 sanity check (dark): lesson with the IDE closed and open
  const { ctx, page } = await newPage('dark', [1280, 800]);
  await openLesson(page, REAL, 'dark', 'toc');
  await page.screenshot({ path: path.join(OUT, `sanity-1280-lesson-${REAL}-dark.png`) });
  await openLesson(page, 'sample', 'dark', 'ide', true);
  await page.screenshot({ path: path.join(OUT, 'sanity-1280-ide-dark.png') });
  await ctx.close();
  await browser.close();
  // the Build sheet and the lesson | IDE divider, dragged with real mouse moves across the IDE iframe (pane-drag-check.mjs)
  console.log('\nPane drag checks:');
  const pane = await runPaneChecks({ base: BASE, log: () => {} });
  for (const r of pane) { assertions.push(`${r.pass ? 'ok  ' : 'FAIL'} panes: ${r.text}`); if (!r.pass) problems.push(`panes: ${r.text}`); }
  console.log(`  ${pane.filter((r) => r.pass).length}/${pane.length} passed`);
} finally {
  setMarkers(false);
  if (realProgress !== undefined) writeFileSync(PROGRESS, realProgress); else if (existsSync(PROGRESS)) unlinkSync(PROGRESS);
  await fetch(`${BASE}/api/ide/theme`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ theme: 'dark' }) }).catch(() => {});
  await browser.close();
}

console.log('\nOLED / theme assertions:');
for (const a of assertions) console.log(' ', a);
console.log(`\nSaved to ${OUT}`);
if (problems.length) { console.log('\nProblems:'); for (const p of [...new Set(problems)]) console.log(' -', p); process.exitCode = 1; } else console.log('No console errors, page errors or failed assertions.');
