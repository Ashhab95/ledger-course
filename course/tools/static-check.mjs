#!/usr/bin/env node
// Smoke test of the read-only edition (scripts/export-static.mjs): serves dist-site/ under its base path the way GitHub
// Pages does (404.html for unknown paths) and drives it in a browser. --shots DIR also saves README screenshots.
//   node course/tools/static-check.mjs [--dir dist-site] [--base /ledger-course/] [--shots docs/screenshots]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const DIR = path.resolve(ROOT, arg('dir', 'dist-site'));
const BASE = arg('base', '/ledger-course/');
const SHOTS = arg('shots') ? path.resolve(ROOT, arg('shots')) : undefined;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const rel = url.pathname.startsWith(BASE) ? decodeURIComponent(url.pathname.slice(BASE.length)) : undefined;
  let file = rel === undefined ? undefined : path.join(DIR, rel || 'index.html');
  if (file && existsSync(file) && statSync(file).isFile()) { res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); return res.end(readFileSync(file)); }
  res.writeHead(404, { 'content-type': 'text/html' }); res.end(readFileSync(path.join(DIR, '404.html')));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const problems = [];
const browser = await chromium.launch();
try {
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.addInitScript((t) => { try { localStorage.setItem('ledger-course.settings', JSON.stringify({ theme: t })); } catch { /* ignore */ } }, theme);
    const page = await ctx.newPage();
    const failed = [];
    page.on('response', (r) => { if (r.status() >= 400 && !(r.status() === 404 && r.request().isNavigationRequest())) failed.push(`${r.status()} ${r.url()}`); });
    page.on('pageerror', (e) => failed.push(`pageerror ${e.message}`));
    const shot = async (name, opts = {}) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}-${theme}.png`), ...opts }); } };

    await page.goto(`${origin}${BASE}`);
    await page.getByText('read-only edition', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(600);
    await shot('dashboard');
    const map = page.locator('section.map');
    if (await map.count()) { await map.evaluate((el) => el.scrollIntoView({ block: 'start' })); await page.waitForTimeout(500); await shot('dashboard-map'); }

    // a deep link, served through 404.html as on GitHub Pages
    await page.goto(`${origin}${BASE}lesson/20`);
    await page.locator('.lesson-body h2').first().waitFor({ timeout: 15000 });
    if (!page.url().endsWith(`${BASE}lesson/20`)) problems.push(`${theme}: deep link ended at ${page.url()}`);
    const tabs = await page.locator('[role="tab"], .seg button').allTextContents();
    if (tabs.some((t) => /Build|IDE/.test(t))) problems.push(`${theme}: Build/IDE tabs are shown: ${tabs.join(' | ')}`);
    await page.waitForTimeout(500);
    await shot('lesson');
    const fig = page.locator('.lesson-body figure').nth(1);
    await fig.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    await shot('lesson-figure');

    // quiz, graded in the browser
    const quiz = page.locator('app-quiz');
    await quiz.scrollIntoViewIfNeeded();
    const questions = quiz.locator('li.q');
    const n = await questions.count();
    for (let i = 0; i < n; i++) await questions.nth(i).locator('label').first().click();
    await quiz.locator('.quiz__foot .btn--primary').click();
    await quiz.locator('li.q--right, li.q--wrong').first().waitFor({ timeout: 5000 }).catch(() => problems.push(`${theme}: quiz showed no score`));
    await page.waitForTimeout(300);
    await shot('quiz');

    // mark as read → progress on the dashboard, from localStorage
    await page.getByRole('button', { name: 'Mark as read' }).first().click();
    await page.getByText('You have read this lesson').waitFor({ timeout: 5000 }).catch(() => problems.push(`${theme}: mark as read did nothing`));
    const state = await page.evaluate(() => localStorage.getItem('ledger-course.static.state'));
    if (!state?.includes('"17":true')) problems.push(`${theme}: read mark not stored (${state})`);

    await page.goto(`${origin}${BASE}settings`);
    await page.getByRole('heading', { name: /settings/i }).first().waitFor({ timeout: 10000 });
    for (const f of failed) problems.push(`${theme}: ${f}`);
    await ctx.close();
  }
} finally {
  await browser.close(); server.close();
}
if (problems.length) { console.error(`✘ read-only site: ${problems.length} problem(s)\n  - ${problems.join('\n  - ')}`); process.exit(1); }
console.log(`✔ read-only site: dashboard, deep link, quiz, mark-as-read and settings work in both themes${SHOTS ? `; screenshots in ${path.relative(ROOT, SHOTS)}/` : ''}`);
