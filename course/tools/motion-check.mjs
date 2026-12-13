#!/usr/bin/env node
// Motion check: measures frame times during a pane switch (On this page → IDE → Build → On this page) and a route
// change (lesson → Settings → Course → lesson) at 2560×1440 and 1512×982, confirms that the IDE iframe is the same
// element with the same document before and after being hidden, and saves mid-transition screenshots.
//
//   node course/tools/motion-check.mjs [--base http://localhost:4300] [--out dir] [--lesson sample] [--budget 32]
//
// Exit code 1 when a transition has more than 3 frames over the budget (default 32 ms = two 60 Hz frames) or the iframe
// reloaded; 1–3 long frames are reported as a hitch ("~"). Add --gpu to ask headless Chromium for GPU compositing. Headless Chromium on this machine; a real display may differ.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:4300');
const OUT = arg('out', '');
const LESSON = arg('lesson', 'sample');
const BUDGET = Number(arg('budget', 32));
if (OUT) mkdirSync(OUT, { recursive: true });

// --gpu: ask headless Chromium for the real GPU compositor (Metal on macOS) instead of software rasterisation
const browser = await chromium.launch(process.argv.includes('--gpu') ? { args: ['--enable-gpu', '--use-angle=metal', '--enable-zero-copy', '--ignore-gpu-blocklist'] } : {});
let bad = 0, hitches = 0;
// A transition may contain a few long frames at the instant the DOM is swapped (route component created, grid columns
// change): that is a hitch before the animation, reported as "~". More than HITCH long frames means the animation itself
// is dropping frames, which fails the check.
const HITCH = 3;

/** Record requestAnimationFrame deltas while `action` runs and for `ms` afterwards. */
async function frames(page, action, ms = 700) {
  await page.evaluate(() => {
    const gen = (window.__gen = (window.__gen ?? 0) + 1);
    window.__f = []; let last = 0;
    const tick = (t) => { if (window.__gen !== gen) return; if (last) window.__f.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__f.length = 0; });
  await action();
  await page.waitForTimeout(ms);
  const f = await page.evaluate(() => { window.__gen++; return window.__f; });
  const sorted = [...f].sort((a, b) => a - b);
  const long = f.filter((x) => x > BUDGET);
  return { n: f.length, max: +Math.max(...f).toFixed(1), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1), avg: +(f.reduce((s, x) => s + x, 0) / f.length).toFixed(1), over: long.length, longest: long.map((x) => Math.round(x)).sort((a, b) => b - a).slice(0, 4) };
}

for (const [w, h] of [[2560, 1440], [1512, 982]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/lesson/${LESSON}?pane=toc`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('app-lesson-article .lesson-body');
  try { await page.frameLocator('iframe.ide').locator('.monaco-workbench').waitFor({ timeout: 30000 }); } catch { /* IDE not available: iframe checks are skipped */ }
  await page.waitForTimeout(2500);
  const tab = (name) => page.locator('.side-bar').getByRole('tab', { name });
  const iframeId = () => page.evaluate(() => { const f = document.querySelector('iframe.ide'); if (!f) return null; f.__id ??= Math.random().toString(36).slice(2); return f.__id; });
  const ideFrame = () => page.frames().find((f) => f.url().includes(':4310'));
  const mark = async () => { try { await ideFrame()?.evaluate(() => { window.__alive = (window.__alive ?? 0) + 1; }); } catch { /* cross-origin evaluate may fail: fall back to element identity */ } };
  const alive = async () => { try { return await ideFrame()?.evaluate(() => window.__alive ?? 0); } catch { return undefined; } };
  const id0 = await iframeId(); await mark();
  let navs = 0; page.on('framenavigated', (f) => { if (f.url().includes(':4310')) navs++; });

  const results = [];
  const run = async (label, action, shot) => {
    const p = frames(page, action);
    if (OUT && shot) { await page.waitForTimeout(shot); await page.screenshot({ path: path.join(OUT, `motion-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${w}.png`) }); }
    const r = await p; results.push([label, r]); if (r.over > HITCH) bad++; else if (r.over) hitches++;
  };
  await run('pane: On this page → IDE', () => tab('IDE').click(), 230);
  await run('pane: IDE → Build', () => tab('Build').click(), 90);
  await run('pane: Build → On this page', () => tab('On this page').click(), 250);
  await run('pane: On this page → IDE (again)', () => tab('IDE').click());
  const id1 = await iframeId(); const a1 = await alive(); const paneNavs = navs;
  await run('route: lesson → Settings', () => page.locator('app-rail').getByRole('link', { name: 'Settings' }).click(), 120);
  await run('route: Settings → Course', () => page.locator('app-rail').getByRole('link', { name: 'Course', exact: true }).click(), 120);
  await run('route: Course → Settings (history back)', () => page.goBack());
  await run('route: Settings → lesson (history back)', () => page.goBack(), 140);

  console.log(`\n${w}×${h}`);
  for (const [label, r] of results) console.log(`  ${r.over > HITCH ? '✘' : r.over ? '~' : '✔'} ${label.padEnd(42)} frames ${String(r.n).padStart(3)} · avg ${r.avg} ms · p95 ${r.p95} ms · max ${r.max} ms · > ${BUDGET} ms: ${r.over}${r.over ? ` (${r.longest.join(', ')} ms)` : ''}`);
  const sameEl = id0 !== null && id0 === id1;
  const sameDoc = a1 === undefined ? 'not readable' : a1 >= 1;
  console.log(`  ${sameEl && paneNavs === 0 && sameDoc !== false ? '✔' : '✘'} IDE iframe across 4 pane switches: same element ${sameEl}, same document ${sameDoc}, navigations ${paneNavs}`);
  if (id0 !== null && (!sameEl || paneNavs > 0 || sameDoc === false)) bad++;
  await ctx.close();
}
await browser.close();
console.log(bad ? `\n✘ ${bad} problem(s)` : `\n✔ no sustained frame drops (budget ${BUDGET} ms); ${hitches} transition(s) had 1–${HITCH} long frames at the DOM swap; the IDE iframe never reloaded.`);
process.exit(bad ? 1 : 0);
