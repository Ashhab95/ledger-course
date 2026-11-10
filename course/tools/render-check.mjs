#!/usr/bin/env node
// Render-check for lesson diagrams: renders every ```diagram fence of a lesson through /dev/diagrams at the REAL lesson
// column widths (≈530px at 1440, ≈487px at 1024) in both palettes and fails when
//   • a figure is wider than the column (it would scroll sideways),
//   • any text renders below 11px (effective size after every scale transform),
//   • any text lies outside its SVG viewBox (overflow / clipping),
//   • the spec itself failed validation.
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
if (OUT) mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
let figures = 0;

for (const width of WIDTHS) {
  for (const theme of ['dark', 'light']) {
    const page = await browser.newPage({ viewport: { width: Math.max(900, width + 300), height: 1200 } });
    await page.goto(`${BASE}/dev/diagrams?lesson=${encodeURIComponent(LESSON)}&theme=${theme}&w=${width}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const report = await page.evaluate(({ minFont, col }) => {
      const out = [];
      document.querySelectorAll('.fig').forEach((fig, i) => {
        const n = i + 1;
        const err = fig.querySelector('.dk-error');
        if (err) { out.push({ fig: n, kind: 'invalid', detail: err.textContent.trim().slice(0, 200) }); return; }
        const svg = fig.querySelector('svg.dk-svg');
        if (!svg) { out.push({ fig: n, kind: 'missing-svg' }); return; }
        const natural = Number(svg.getAttribute('data-width') || svg.getAttribute('width'));
        if (natural > col + 0.5) out.push({ fig: n, kind: 'too-wide', detail: `${natural}px > column ${col}px` });
        const vb = svg.viewBox.baseVal;
        const svgCtm = svg.getScreenCTM();
        const inv = svgCtm.inverse();
        let minSize = Infinity;
        svg.querySelectorAll('text').forEach((t) => {
          const ctm = t.getScreenCTM();
          if (!ctm) return;
          const scale = Math.hypot(ctm.a, ctm.b); // effective device scale incl. panel fit() and svg scaling
          const size = parseFloat(getComputedStyle(t).fontSize) * scale / (window.devicePixelRatio || 1);
          minSize = Math.min(minSize, size);
          const b = t.getBBox();
          const m = inv.multiply(ctm);
          const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
          const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
          if (Math.min(...xs) < -0.5 || Math.max(...xs) > vb.width + 0.5 || Math.min(...ys) < -0.5 || Math.max(...ys) > vb.height + 0.5) {
            out.push({ fig: n, kind: 'overflow', detail: `"${(t.textContent || '').slice(0, 40)}" x∈[${Math.round(Math.min(...xs))},${Math.round(Math.max(...xs))}] y∈[${Math.round(Math.min(...ys))},${Math.round(Math.max(...ys))}] vs ${vb.width}×${vb.height}` });
          }
        });
        if (minSize < minFont) out.push({ fig: n, kind: 'small-text', detail: `smallest text ${minSize.toFixed(1)}px < ${minFont}px` });
        out.push({ fig: n, kind: 'ok', natural, minSize: Number.isFinite(minSize) ? +minSize.toFixed(1) : null });
      });
      return out;
    }, { minFont: MIN_FONT, col: width });
    const figs = new Set(report.map((r) => r.fig));
    figures = Math.max(figures, figs.size);
    for (const r of report) {
      if (r.kind === 'ok') continue;
      failures.push(`${theme} @${width}px — figure ${r.fig}: ${r.kind}${r.detail ? ` (${r.detail})` : ''}`);
    }
    const oks = report.filter((r) => r.kind === 'ok');
    console.log(`${theme} @${width}px: ${figs.size} figures, min text ${Math.min(...oks.map((r) => r.minSize ?? 99)).toFixed(1)}px, widths ${oks.map((r) => r.natural).join('/')}`);
    if (OUT) await page.screenshot({ path: path.join(OUT, `render-check-${LESSON}-${theme}-${width}.png`), fullPage: true });
    await page.close();
  }
}
await browser.close();

if (failures.length) {
  console.log(`\n✘ ${failures.length} problem(s) in lesson ${LESSON}:`);
  for (const f of failures) console.log(' -', f);
  process.exit(1);
}
console.log(`\n✔ lesson ${LESSON}: ${figures} figures render within the column at ${WIDTHS.join('/')}px with text ≥ ${MIN_FONT}px in both palettes.`);
