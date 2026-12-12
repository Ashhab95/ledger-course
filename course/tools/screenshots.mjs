#!/usr/bin/env node
// Capture the course UI into screenshots/: dashboard, lesson with passing checks, lesson with failing checks,
// diff view, quiz — each in dark + light at 1440×900 and 1024×768 (20 PNGs) plus /dev/diagrams in both themes.
//
//   node course/tools/screenshots.mjs [--lesson sample] [--base http://localhost:4300] [--out screenshots] [--practice <dir>]
//
// The server must be running. Uses the sample lesson by default (its checks are `test -f exists.txt` etc. in practice/).
import { chromium } from 'playwright';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:4300');
const LESSON = arg('lesson', 'sample');
const OUT = path.resolve(ROOT, arg('out', 'screenshots'));
const PRACTICE = path.resolve(ROOT, arg('practice', 'practice'));
const SIZES = [[1440, 900], [1024, 768]];
// The UI exposes only the OLED dark theme; `--light` adds light variants through the hidden ?theme=light flag (diagram render-check).
const THEMES = process.argv.includes('--light') ? ['dark', 'light'] : ['dark'];
mkdirSync(OUT, { recursive: true });

const markerFiles = ['exists.txt', 'also-exists.txt'].map((f) => path.join(PRACTICE, f));
const setMarkers = (present) => { for (const f of markerFiles) { if (present) writeFileSync(f, 'created by the screenshot pass\n'); else if (existsSync(f)) unlinkSync(f); } };

const browser = await chromium.launch();
const problems = [];

async function newPage(theme, [w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => {
    sessionStorage.setItem('ledger-course.theme', t);
    localStorage.setItem('ledger-course.drawer', 'true');
    localStorage.setItem('ledger-course.split', '54');
  }, theme);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${theme}/${w}: pageerror ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes(':4310/')) problems.push(`${theme}/${w}: HTTP ${r.status()} ${r.url()}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${theme}/${w}: console ${m.text()}`); });
  return { ctx, page };
}

async function openLesson(page) {
  await page.goto(`${BASE}/lesson/${LESSON}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.lesson-body', { timeout: 30000 });
  // wait for the IDE iframe to paint its workbench (best effort)
  try { await page.frameLocator('iframe.ide').locator('.monaco-workbench').waitFor({ timeout: 25000 }); await page.waitForTimeout(2500); } catch { await page.waitForTimeout(1500); }
}

async function dismissToasts(page) {
  await page.evaluate(() => document.querySelectorAll('app-toasts .toast button').forEach((b) => b.click()));
  await page.waitForTimeout(150);
}

/** The embedded editor must sit on the OLED palette: editor #0a0a0a, side/activity bars #000 (D-P3-08). */
async function assertIdeColours(page, tag) {
  const frame = page.frames().find((f) => f.url().includes(':4310'));
  if (!frame) { problems.push(`${tag}: IDE iframe not found`); return; }
  try {
    const c = await frame.evaluate(() => {
      const bg = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).backgroundColor : null; };
      return { sidebar: bg('.monaco-workbench .part.sidebar'), activity: bg('.monaco-workbench .part.activitybar'), editor: bg('.monaco-workbench .part.editor > .content') ?? bg('.monaco-editor-background'), status: bg('.monaco-workbench .part.statusbar') };
    });
    const expect = { sidebar: 'rgb(0, 0, 0)', activity: 'rgb(0, 0, 0)', editor: 'rgb(10, 10, 10)', status: 'rgb(0, 0, 0)' };
    for (const [k, want] of Object.entries(expect)) if (c[k] && c[k] !== want) problems.push(`${tag}: IDE ${k} background is ${c[k]}, expected ${want}`);
    console.log(`  IDE colours (${tag}):`, JSON.stringify(c));
  } catch (e) { problems.push(`${tag}: could not read IDE colours (${e.message})`); }
}

async function runChecks(page) {
  await page.getByRole('button', { name: /Check my work/ }).first().click();
  // the previous run's summary is removed first, then the new one appears when the stream is done
  await page.locator('app-build-drawer .summary').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  await page.locator('app-build-drawer .summary').waitFor({ state: 'visible', timeout: 90000 });
  await page.waitForTimeout(400);
  await dismissToasts(page);
}

for (const theme of THEMES) {
  for (const size of SIZES) {
    const tag = `${theme}-${size[0]}`;
    const { ctx, page } = await newPage(theme, size);

    // dashboard
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.phase-grid', { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `dashboard-${tag}.png`) });
    // the architecture map lives below the fold at 900px: capture it scrolled into view as well
    await page.locator('.map').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `dashboard-map-${tag}.png`) });

    // lesson — code block + diagram in the real column (figure 0.4 is followed by code blocks) and the Task tab
    setMarkers(true);
    await openLesson(page);
    await assertIdeColours(page, tag);
    await page.getByRole('tab', { name: 'Task' }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `task-tab-${tag}.png`) });
    await page.evaluate(() => document.querySelector('.dk-figure[data-figure="0.4"]')?.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => document.querySelector('.pane--lesson')?.scrollBy(0, -16));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `lesson-code-diagram-${tag}.png`) });
    await page.evaluate(() => document.querySelector('.pane--lesson')?.scrollTo(0, 0));

    // lesson — passing checks
    await runChecks(page);
    await page.screenshot({ path: path.join(OUT, `lesson-passing-${tag}.png`) });

    // lesson — failing checks
    setMarkers(false);
    await runChecks(page);
    await page.screenshot({ path: path.join(OUT, `lesson-failing-${tag}.png`) });

    // diff view
    await page.getByRole('tab', { name: 'Solution' }).click();
    await page.getByRole('button', { name: /Show solution diff/ }).click();
    await page.locator('.diff-file').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(300);
    await dismissToasts(page);
    await page.screenshot({ path: path.join(OUT, `diff-${tag}.png`) });

    // quiz — answer everything, submit, show explanations
    const quiz = page.locator('app-quiz');
    await quiz.scrollIntoViewIfNeeded();
    const questions = await quiz.locator('.q').count();
    for (let i = 0; i < questions; i++) {
      // pick a mix of right and wrong answers so both states are visible
      await quiz.locator('.q').nth(i).locator('.opt').nth(i === 1 ? 0 : 2).click();
    }
    await quiz.getByRole('button', { name: 'Check answers' }).click();
    await quiz.locator('.score').waitFor({ timeout: 15000 });
    await quiz.locator('.q').first().scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('.pane--lesson')?.scrollBy(0, -80));
    await page.waitForTimeout(300);
    await dismissToasts(page);
    await page.screenshot({ path: path.join(OUT, `quiz-${tag}.png`) });

    await ctx.close();
    console.log(`✔ ${tag}`);
  }
}

// dev diagrams page: both palettes, full page (the render-check needs light too)
for (const theme of ['dark', 'light']) {
  const { ctx, page } = await newPage(theme, [900, 1200]);
  await page.goto(`${BASE}/dev/diagrams?theme=${theme}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, `dev-diagrams-${theme}.png`), fullPage: true });
  await ctx.close();
}
setMarkers(false);
await browser.close();
console.log(`\nSaved to ${OUT}`);
if (problems.length) { console.log('\nBrowser problems:'); for (const p of problems) console.log(' -', p); process.exitCode = 1; } else console.log('No console errors or page errors.');
