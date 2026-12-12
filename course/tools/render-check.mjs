#!/usr/bin/env node
// Render-check for lesson diagrams: renders every ```diagram fence of a lesson through /dev/diagrams at the REAL lesson
// column widths (≈530px at 1440, ≈487px at 1024) in both palettes and FAILS when
//   • the spec failed validation (incl. the kit's layout diagnostics),
//   • a figure is wider than the column (it would scroll sideways),
//   • any text renders below 11px (effective size after every scale transform),
//   • any text lies outside its SVG viewBox,
//   • any node label lies outside its node rectangle,
//   • any two text / pill boxes intersect,
//   • a label pill covers a whole edge or an edge's arrowhead.
//
//   node course/tools/render-check.mjs [--lesson sample|NN] [--widths 530,487] [--base http://localhost:4300] [--out dir]
//
// The helper server must be running. Exit code 1 on any failure. Used by the P4 content validator.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:4300');
const LESSON = arg('lesson', 'sample');
const WIDTHS = String(arg('widths', '530,487')).split(',').map(Number);
const OUT = arg('out', '');
const MIN_FONT = 11;
const MAX_WIDTH = Number(arg('max-width', 560)); // CLAUDE.md: specs ≤ 560px; wider than the column only scrolls
const warnings = [];
if (OUT) mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
let figures = 0;

for (const width of WIDTHS) {
  for (const theme of ['dark', 'light']) {
    const page = await browser.newPage({ viewport: { width: Math.max(900, width + 300), height: 1200 } });
    await page.goto(`${BASE}/dev/diagrams?lesson=${encodeURIComponent(LESSON)}&theme=${theme}&w=${width}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const report = await page.evaluate(({ minFont, col, maxW }) => {
      const out = [];
      const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      const inter = (a, b) => { const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)); const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return { x, y, area: x * y }; };
      const contains = (a, b, tol = 1) => b.x >= a.x - tol && b.y >= a.y - tol && b.x + b.w <= a.x + a.w + tol && b.y + b.h <= a.y + a.h + tol;
      const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      const txt = (t) => (t.textContent || '').trim().slice(0, 40);
      document.querySelectorAll('.fig').forEach((fig, i) => {
        const n = i + 1;
        const err = fig.querySelector('.dk-error');
        if (err) { out.push({ fig: n, kind: 'invalid', detail: err.textContent.trim().slice(0, 240) }); return; }
        const svg = fig.querySelector('svg.dk-svg');
        if (!svg) { out.push({ fig: n, kind: 'missing-svg' }); return; }
        const natural = Number(svg.getAttribute('data-width') || svg.getAttribute('width'));
        if (natural > maxW + 0.5) out.push({ fig: n, kind: 'too-wide', detail: `${natural}px > ${maxW}px (the contract's maximum; the column is ${col}px)` });
        else if (natural > col + 0.5) out.push({ fig: n, kind: 'warn-scrolls', detail: `${natural}px > column ${col}px (scrolls sideways)` });
        const vb = svg.viewBox.baseVal;
        const inv = svg.getScreenCTM().inverse();
        let minSize = Infinity;
        svg.querySelectorAll('text').forEach((t) => {
          const ctm = t.getScreenCTM(); if (!ctm) return;
          const scale = Math.hypot(ctm.a, ctm.b);
          minSize = Math.min(minSize, parseFloat(getComputedStyle(t).fontSize) * scale / (window.devicePixelRatio || 1));
          const b = t.getBBox(); const m = inv.multiply(ctm);
          const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
          const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
          if (Math.min(...xs) < -0.5 || Math.max(...xs) > vb.width + 0.5 || Math.min(...ys) < -0.5 || Math.max(...ys) > vb.height + 0.5) out.push({ fig: n, kind: 'overflow', detail: `"${txt(t)}" outside the ${vb.width}×${vb.height} viewBox` });
        });
        if (minSize < minFont - 0.05) out.push({ fig: n, kind: 'small-text', detail: `smallest text ${minSize.toFixed(1)}px < ${minFont}px` });
        // node label inside its node rect
        svg.querySelectorAll('g.dk-node').forEach((g) => {
          const rect = g.querySelector('rect'); if (!rect) return;
          const rr = rectOf(rect);
          g.querySelectorAll('text').forEach((t) => { const tr = rectOf(t); if (tr.w && !contains(rr, tr, 1.5)) out.push({ fig: n, kind: 'label-outside-node', detail: `"${txt(t)}" (${Math.round(tr.w)}px) exceeds its ${Math.round(rr.w)}px box` }); });
        });
        // text/pill boxes must not intersect each other
        const boxes = [];
        svg.querySelectorAll('g.dk-pill').forEach((g) => { const r = g.querySelector('rect'); if (r) boxes.push({ r: rectOf(r), label: `pill "${txt(g)}"` }); });
        svg.querySelectorAll('text').forEach((t) => { if (t.closest('g.dk-pill')) return; const r = rectOf(t); if (r.w > 0) boxes.push({ r, label: `text "${txt(t)}"` }); });
        for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
          const v = inter(boxes[a].r, boxes[b].r);
          if (v.x > 3 && v.y > 3) out.push({ fig: n, kind: 'label-collision', detail: `${boxes[a].label} × ${boxes[b].label} (${Math.round(v.x)}×${Math.round(v.y)}px)` });
        }
        // pills must not cover an edge entirely or its arrowhead(s)
        const pills = boxes.filter((b) => b.label.startsWith('pill'));
        svg.querySelectorAll('path.dk-edge').forEach((p) => {
          const d = p.getAttribute('d') || '';
          const nums = [...d.matchAll(/[ML]\s*(-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
          if (nums.length < 2) return;
          const ctm = p.getScreenCTM(); const toScreen = (q) => ({ x: ctm.a * q.x + ctm.c * q.y + ctm.e, y: ctm.b * q.x + ctm.d * q.y + ctm.f });
          const ends = [];
          if (p.hasAttribute('marker-end')) ends.push(toScreen(nums[nums.length - 1]));
          if (p.hasAttribute('marker-start')) ends.push(toScreen(nums[0]));
          const pr = rectOf(p);
          for (const pill of pills) {
            if (contains(pill.r, pr, 2)) out.push({ fig: n, kind: 'pill-covers-edge', detail: `${pill.label} covers the whole edge` });
            for (const e of ends) if (inside(pill.r, e)) out.push({ fig: n, kind: 'pill-covers-arrowhead', detail: `${pill.label} hides an arrowhead` });
          }
        });
        out.push({ fig: n, kind: 'ok', natural, minSize: Number.isFinite(minSize) ? +minSize.toFixed(1) : null });
      });
      return out;
    }, { minFont: MIN_FONT, col: width, maxW: MAX_WIDTH });
    const figs = new Set(report.map((r) => r.fig));
    figures = Math.max(figures, figs.size);
    for (const r of report) if (r.kind === 'warn-scrolls') warnings.push(`${theme} @${width}px — figure ${r.fig}: ${r.detail}`); else if (r.kind !== 'ok') failures.push(`${theme} @${width}px — figure ${r.fig}: ${r.kind}${r.detail ? ` (${r.detail})` : ''}`);
    const oks = report.filter((r) => r.kind === 'ok');
    console.log(`${theme} @${width}px: ${figs.size} figures, min text ${oks.length ? Math.min(...oks.map((r) => r.minSize ?? 99)).toFixed(1) : '-'}px, widths ${oks.map((r) => r.natural).join('/')}`);
    if (OUT) await page.screenshot({ path: path.join(OUT, `render-check-${LESSON}-${theme}-${width}.png`), fullPage: true });
    await page.close();
  }
}
await browser.close();

for (const w of [...new Set(warnings)]) console.log(' ~', w);
const unique = [...new Set(failures)];
if (unique.length) {
  console.log(`\n✘ ${unique.length} problem(s) in lesson ${LESSON}:`);
  for (const f of unique) console.log(' -', f);
  process.exit(1);
}
console.log(`\n✔ lesson ${LESSON}: ${figures} figures render within the column at ${WIDTHS.join('/')}px, text ≥ ${MIN_FONT}px, no label collisions, in both palettes.`);
