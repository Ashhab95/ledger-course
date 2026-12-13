#!/usr/bin/env node
// Render-check for lesson figures and code blocks, in the REAL lesson page (CLAUDE.md "READING LAYOUT AND TARGET SCREENS").
// Every lesson is opened at the two target viewports (2560×1440 and 1512×982), with the IDE pane closed (pane=toc) and
// open (pane=ide), in both themes, plus the minimum and maximum Settings column width. It FAILS when
//   • a figure's spec is invalid,
//   • a figure is clipped by its column or anything scrolls sideways (figure wrapper, code block, the lesson pane),
//   • a figure's natural width exceeds the contract's 560px (+16px margins),
//   • any figure text lies outside its SVG viewBox,
//   • a node label lies outside its node rectangle,
//   • two labels / pills overlap, or a pill hides a whole edge or an arrowhead,
//   • a pill's or note's text is wider than its box, anything of the drawing sits on the legend, or a timeline marker
//     line runs through a segment label,
//   • figure text renders below 9.5px after scaling (below 11px is a warning).
//
//   node course/tools/render-check.mjs [--lesson sample|NN[,NN…]] [--base http://localhost:4300] [--out dir]
//                                      [--viewports 2560x1440,1512x982] [--panes toc,ide] [--no-settings-widths]
//
// The helper server must be running. Exit code 1 on any failure.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:4300');
const LESSONS = String(arg('lesson', 'sample')).split(',').map((s) => s.trim()).filter(Boolean);
const VIEWPORTS = String(arg('viewports', '2560x1440,1512x982')).split(',').map((v) => v.split('x').map(Number));
const PANES = String(arg('panes', 'toc,ide')).split(',');
const SETTINGS_WIDTHS = process.argv.includes('--no-settings-widths') ? [] : [640, 1600]; // min / max of Settings → Reading column width
const OUT = arg('out', '');
const WARN_FONT = 11, MIN_FONT = 9.5, MAX_NATURAL = 576;
if (OUT) mkdirSync(OUT, { recursive: true });

try { const h = await fetch(`${BASE}/api/health`); if (!h.ok) throw new Error(String(h.status)); } catch { console.error(`No course server on ${BASE} — start it with "npm start" (or "npm run server") first.`); process.exit(2); }

const browser = await chromium.launch();
let bad = 0;

async function inspect(page) {
  return page.evaluate(({ warnFont, minFont, maxNatural }) => {
    const out = [];
    document.querySelectorAll('.lesson-body details').forEach((d) => { d.open = true; });
    const body = document.querySelector('app-lesson-article .lesson-body');
    const pane = document.querySelector('.pane--lesson');
    if (!body || !pane) return [{ fig: '-', kind: 'no-lesson', detail: 'the lesson page did not render' }];
    const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const inter = (a, b) => { const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)); const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return { x, y }; };
    const contains = (a, b, tol = 1) => b.x >= a.x - tol && b.y >= a.y - tol && b.x + b.w <= a.x + a.w + tol && b.y + b.h <= a.y + a.h + tol;
    const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const txt = (t) => (t.textContent || '').trim().slice(0, 40);
    const col = rectOf(body);
    if (pane.scrollWidth > pane.clientWidth + 1) out.push({ fig: '-', kind: 'page-scrolls-sideways', detail: `lesson pane content is ${pane.scrollWidth}px wide in a ${pane.clientWidth}px pane` });
    body.querySelectorAll('.dk-error').forEach((e) => out.push({ fig: '?', kind: 'invalid', detail: e.textContent.trim().slice(0, 240) }));
    body.querySelectorAll('.code-block, .table-wrap').forEach((b, i) => {
      const r = rectOf(b);
      const pre = b.querySelector('pre') ?? b;
      if (r.w && (r.x < col.x - 1 || r.x + r.w > col.x + col.w + 1)) out.push({ fig: '-', kind: 'block-clipped', detail: `${b.className.split(' ')[0]} #${i + 1} sticks out of the column` });
      if (b.classList.contains('code-block') && pre.scrollWidth > pre.clientWidth + 1) out.push({ fig: '-', kind: 'code-cut-off', detail: `code block #${i + 1} is ${pre.scrollWidth}px wide in ${pre.clientWidth}px (a line is cut off)` });
    });
    body.querySelectorAll('.dk-figure').forEach((fig) => {
      const n = fig.getAttribute('data-figure') || '?';
      const svg = fig.querySelector('svg.dk-svg');
      if (!svg) { out.push({ fig: n, kind: 'missing-svg' }); return; }
      const sr = rectOf(svg);
      const parent = rectOf(fig.parentElement);
      const natural = Number(svg.getAttribute('data-width') || svg.getAttribute('width'));
      if (natural > maxNatural + 0.5) out.push({ fig: n, kind: 'too-wide', detail: `natural width ${natural}px > ${maxNatural}px (spec width must be ≤ 560)` });
      if (sr.x < parent.x - 1 || sr.x + sr.w > parent.x + parent.w + 1) out.push({ fig: n, kind: 'clipped', detail: `figure spans ${Math.round(sr.x)}…${Math.round(sr.x + sr.w)}px but its column is ${Math.round(parent.x)}…${Math.round(parent.x + parent.w)}px` });
      const sc = fig.querySelector('.dk-scroll');
      if (sc && sc.scrollWidth > sc.clientWidth + 1) out.push({ fig: n, kind: 'scrolls-sideways', detail: `${sc.scrollWidth}px of figure in a ${sc.clientWidth}px wrapper` });
      const vb = svg.viewBox.baseVal;
      const inv = svg.getScreenCTM().inverse();
      let minSize = Infinity;
      svg.querySelectorAll('text').forEach((t) => {
        const ctm = t.getScreenCTM(); if (!ctm) return;
        minSize = Math.min(minSize, parseFloat(getComputedStyle(t).fontSize) * Math.hypot(ctm.a, ctm.b));
        t.querySelectorAll('tspan[font-size]').forEach((ts) => { minSize = Math.min(minSize, parseFloat(ts.getAttribute('font-size')) * Math.hypot(ctm.a, ctm.b)); });
        const b = t.getBBox(); const m = inv.multiply(ctm);
        const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        if (Math.min(...xs) < -0.5 || Math.max(...xs) > vb.width + 0.5 || Math.min(...ys) < -0.5 || Math.max(...ys) > vb.height + 0.5) out.push({ fig: n, kind: 'text-outside-figure', detail: `"${txt(t)}" lies outside the ${vb.width}×${vb.height} viewBox (it would be cut off)` });
      });
      // edges, markers and boxes must stay inside the viewBox too
      svg.querySelectorAll('path.dk-edge, g.dk-node rect, g.dk-pill rect, rect.dk-seg').forEach((el) => {
        const ctm = el.getScreenCTM(); if (!ctm) return;
        const b = el.getBBox(); const m = inv.multiply(ctm);
        const pts = [[b.x, b.y], [b.x + b.width, b.y + b.height]].map(([x, y]) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
        if (Math.min(pts[0].x, pts[1].x) < -1 || Math.max(pts[0].x, pts[1].x) > vb.width + 1 || Math.min(pts[0].y, pts[1].y) < -1 || Math.max(pts[0].y, pts[1].y) > vb.height + 1) out.push({ fig: n, kind: 'shape-outside-figure', detail: `a ${el.tagName} (${el.getAttribute('class') || el.parentElement.getAttribute('class')}) lies outside the viewBox` });
      });
      if (minSize < minFont - 0.05) out.push({ fig: n, kind: 'small-text', detail: `smallest text ${minSize.toFixed(1)}px < ${minFont}px` });
      else if (minSize < warnFont - 0.05) out.push({ fig: n, kind: 'warn-small-text', detail: `smallest text ${minSize.toFixed(1)}px (figure scaled down to ${Math.round((sr.w / natural) * 100)}%)` });
      svg.querySelectorAll('g.dk-node').forEach((g) => {
        const rect = g.querySelector('rect'); if (!rect) return;
        const rr = rectOf(rect);
        g.querySelectorAll('text').forEach((t) => { const tr = rectOf(t); if (tr.w && !contains(rr, tr, 2)) out.push({ fig: n, kind: 'label-outside-node', detail: `"${txt(t)}" (${Math.round(tr.w)}px) exceeds its ${Math.round(rr.w)}px box` }); });
      });
      // a text box must stay inside its container: pill text in its pill, a sequence note's text in its box
      svg.querySelectorAll('g.dk-pill, g.dk-seq-note').forEach((g) => {
        const rect = g.querySelector('rect'); if (!rect) return;
        const rr = rectOf(rect);
        g.querySelectorAll('text').forEach((t) => { if (t.classList.contains('dk-badge-n')) return; const tr = rectOf(t); if (tr.w && (tr.x < rr.x - 1.5 || tr.x + tr.w > rr.x + rr.w + 1.5)) out.push({ fig: n, kind: 'text-outside-its-box', detail: `"${txt(t)}" (${Math.round(tr.w)}px) is wider than its ${Math.round(rr.w)}px ${g.classList.contains('dk-pill') ? 'pill' : 'note box'}` }); });
      });
      // nothing of the drawing may sit on the legend
      const legend = svg.querySelector('g.dk-legend');
      if (legend) {
        const lr = rectOf(legend);
        svg.querySelectorAll('.dk-body text, .dk-body g.dk-pill rect, .dk-body g.dk-node rect').forEach((el) => { const r = rectOf(el); const v = inter(lr, r); if (r.w && v.x > 2 && v.y > 2) out.push({ fig: n, kind: 'overlaps-legend', detail: `${el.tagName === 'text' ? `"${txt(el)}"` : 'a box'} overlaps the legend` }); });
      }
      // a timeline marker line must not run through a segment label
      svg.querySelectorAll('path.dk-marker').forEach((mk) => {
        const ctm = mk.getScreenCTM(); if (!ctm) return;
        const segs = [...(mk.getAttribute('d') || '').matchAll(/M(-?[\d.]+),(-?[\d.]+) L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: ctm.a * +m[1] + ctm.e, y1: ctm.d * +m[2] + ctm.f, y2: ctm.d * +m[4] + ctm.f }));
        svg.querySelectorAll('rect.dk-seg').forEach((seg) => { const t = seg.nextElementSibling; if (!t || t.tagName !== 'text') return; const tr = rectOf(t); for (const sg of segs) if (sg.x > tr.x + 1 && sg.x < tr.x + tr.w - 1 && Math.min(sg.y2, tr.y + tr.h) - Math.max(sg.y1, tr.y) > 3) out.push({ fig: n, kind: 'marker-through-label', detail: `a marker line crosses the segment label "${txt(t)}"` }); });
      });
      const boxes = [];
      svg.querySelectorAll('g.dk-pill').forEach((g) => { const r = g.querySelector('rect'); if (r) boxes.push({ r: rectOf(r), label: `pill "${txt(g)}"`, pill: true }); });
      svg.querySelectorAll('text').forEach((t) => { if (t.closest('g.dk-pill')) return; const r = rectOf(t); if (r.w > 0) boxes.push({ r, label: `text "${txt(t)}"` }); });
      const tol = 3 * (sr.w / natural);
      for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
        const v = inter(boxes[a].r, boxes[b].r);
        if (v.x > tol && v.y > tol) out.push({ fig: n, kind: 'label-collision', detail: `${boxes[a].label} × ${boxes[b].label}` });
      }
      const pills = boxes.filter((b) => b.pill);
      svg.querySelectorAll('path.dk-edge').forEach((p) => {
        const ctm = p.getScreenCTM(); const toScreen = (q) => ({ x: ctm.a * q.x + ctm.c * q.y + ctm.e, y: ctm.b * q.x + ctm.d * q.y + ctm.f });
        const pt = (attr) => { const v = (p.getAttribute(attr) || '').split(',').map(Number); return v.length === 2 && v.every(Number.isFinite) ? toScreen({ x: v[0], y: v[1] }) : undefined; };
        const ends = [];
        if (p.hasAttribute('marker-end') && pt('data-end')) ends.push(pt('data-end'));
        if (p.hasAttribute('marker-start') && pt('data-start')) ends.push(pt('data-start'));
        const pr = rectOf(p);
        for (const pill of pills) {
          if (contains(pill.r, pr, 2)) out.push({ fig: n, kind: 'pill-covers-edge', detail: `${pill.label} covers the whole edge` });
          for (const e of ends) if (inside(pill.r, e)) out.push({ fig: n, kind: 'pill-covers-arrowhead', detail: `${pill.label} hides an arrowhead` });
        }
      });
      out.push({ fig: n, kind: 'ok', scale: +(sr.w / natural).toFixed(2), minSize: Number.isFinite(minSize) ? +minSize.toFixed(1) : null });
    });
    return out;
  }, { warnFont: WARN_FONT, minFont: MIN_FONT, maxNatural: MAX_NATURAL });
}

for (const lesson of LESSONS) {
  const failures = new Map();
  const warnings = new Map();
  let figures = 0;
  const runs = [];
  for (const [w, h] of VIEWPORTS) for (const pane of PANES) for (const theme of ['dark', 'light']) runs.push({ w, h, pane, theme });
  for (const col of SETTINGS_WIDTHS) runs.push({ w: 1512, h: 982, pane: 'toc', theme: 'dark', col });
  for (const run of runs) {
    const tag = `${run.w}×${run.h} ${run.pane === 'ide' ? 'IDE open' : 'IDE closed'} ${run.theme}${run.col ? ` column=${run.col}px` : ''}`;
    const page = await browser.newPage({ viewport: { width: run.w, height: run.h } });
    await page.goto(`${BASE}/lesson/${encodeURIComponent(lesson)}?pane=${run.pane}&theme=${run.theme}`, { waitUntil: 'domcontentloaded' });
    try { await page.waitForSelector('app-lesson-article .lesson-body', { timeout: 30000 }); } catch { /* reported by inspect() */ }
    if (run.col) await page.evaluate((px) => document.documentElement.style.setProperty('--reading-col', `${px}px`), run.col);
    await page.waitForTimeout(500);
    const report = await inspect(page);
    const oks = report.filter((r) => r.kind === 'ok');
    figures = Math.max(figures, oks.length);
    for (const r of report) {
      if (r.kind === 'ok') continue;
      const key = `figure ${r.fig}: ${r.kind}${r.detail ? ` (${r.detail})` : ''}`;
      const map = r.kind.startsWith('warn-') ? warnings : failures;
      map.set(key, [...(map.get(key) ?? []), tag]);
    }
    const scales = oks.map((r) => r.scale);
    console.log(`  ${lesson} · ${tag}: ${oks.length} figures, scale ${scales.length ? `${Math.min(...scales)}–${Math.max(...scales)}×` : '-'}, min text ${oks.length ? Math.min(...oks.map((r) => r.minSize ?? 99)).toFixed(1) : '-'}px`);
    if (OUT) await page.screenshot({ path: path.join(OUT, `render-check-${lesson}-${run.w}-${run.pane}-${run.theme}${run.col ? `-col${run.col}` : ''}.png`), fullPage: false });
    await page.close();
  }
  for (const [k, tags] of warnings) console.log(`  ~ ${k} — ${tags.length} of ${runs.length} layouts`);
  if (failures.size) {
    bad++;
    console.log(`✘ lesson ${lesson}: ${failures.size} problem(s)`);
    for (const [k, tags] of failures) console.log(`  - ${k} — ${tags.length === runs.length ? 'every layout' : tags.join('; ')}`);
  } else {
    console.log(`✔ lesson ${lesson}: ${figures} figures fit their column, unclipped, with no label collisions, at ${VIEWPORTS.map((v) => v.join('×')).join(' and ')} with the IDE pane ${PANES.map((p) => (p === 'ide' ? 'open' : 'closed')).join(' and ')}, in both themes${SETTINGS_WIDTHS.length ? `, and at the ${SETTINGS_WIDTHS.join('/')}px column settings` : ''}.`);
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
