#!/usr/bin/env node
// Preview of the standing map: draws views of a map.json at chosen points of the course into sheets of six figures per theme, and
// prints every kit warning. For whoever edits course/content/_shared/map.json (no server needed).
//
//   npx tsx course/tools/map-preview.mjs --out <dir> [--map <map.json>] [--figures "view:highlight:builtThrough,…"]
//
// Without --figures every lesson view is drawn as it stands after each lesson that changes it (a part or arrow appears).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const OUT = path.resolve(arg('out', path.join(ROOT, '.course-state', 'map-preview')));
const MAP = path.resolve(arg('map', path.join(ROOT, 'course', 'content', '_shared', 'map.json')));
const kit = await import('../diagrams/src/index.ts');
const cur = JSON.parse(readFileSync(path.join(ROOT, 'course', 'content', 'curriculum.json'), 'utf8'));
const order = cur.phases.flatMap((p) => p.lessons);
const data = JSON.parse(readFileSync(MAP, 'utf8'));
kit.registerMap(data, order);

const check = kit.validateMapData(data, kit.validateDiagram);
for (const e of check.errors) console.log(`✘ ${e}`);
for (const w of check.warnings) console.log(`! ${w}`);

let figures = [];
if (arg('figures')) figures = arg('figures').split(',').map((f) => { const [view, highlight, builtThrough] = f.split(':'); return { view, highlight: highlight || undefined, builtThrough: builtThrough || undefined }; });
else for (const [name, view] of Object.entries(data.views)) {
  if ((view.width ?? 0) > 560) continue; // the dashboard's wide view
  // the lessons at which this view changes: when an optional part or a gated arrow first appears
  const steps = new Set();
  const first = (ls) => ls?.length ? [...ls].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] : undefined;
  for (const n of view.nodes) if (n.optional) steps.add(first(n.lessons));
  for (const e of view.edges ?? []) if (e.lessons) steps.add(first(e.lessons));
  const at = [...steps].filter(Boolean).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  figures.push({ view: name, builtThrough: order[Math.max(0, order.indexOf(at[0] ?? order.at(-1)) - 1)] });
  for (const l of at) figures.push({ view: name, builtThrough: l });
  if (!at.includes(order.at(-1))) figures.push({ view: name, builtThrough: order.at(-1), highlight: view.nodes.at(-1).id });
}

let bad = check.errors.length;
const rendered = figures.map((f, i) => {
  const spec = { type: 'map', figure: `0.${i + 1}`, caption: `${f.view} · built through ${f.builtThrough ?? '—'}${f.highlight ? ` · highlight ${f.highlight}` : ''}`, look: 'Look at the layout.', ...f };
  const r = kit.renderDiagramSafe(spec, { idPrefix: `p${i}` });
  if (!r.result.ok) { bad++; console.log(`✘ ${spec.caption}: ${r.result.errors.join('; ')}`); }
  for (const w of r.result.warnings ?? []) console.log(`! ${spec.caption}: ${w}`);
  return r.html;
});

mkdirSync(OUT, { recursive: true });
const css = readFileSync(path.join(ROOT, 'course', 'diagrams', 'palette.css'), 'utf8');
const PER_SHEET = 6; // three across, two down: small enough to read on one screen
const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  for (let s = 0; s * PER_SHEET < rendered.length; s++) {
    const page = await browser.newPage({ viewport: { width: 1790, height: 900 } });
    await page.setContent(`<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>${css}
      body{margin:16px;background:${theme === 'dark' ? '#000' : '#fff'};color:${theme === 'dark' ? '#f5f5f7' : '#15181d'};font:13px -apple-system,system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start}
      figure{margin:0;width:572px} .dk-look{display:none}</style></head><body>${rendered.slice(s * PER_SHEET, (s + 1) * PER_SHEET).join('\n')}</body></html>`);
    const file = path.join(OUT, `map-${theme}-${s + 1}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`wrote ${file}`);
    await page.close();
  }
}
await browser.close();
writeFileSync(path.join(OUT, 'map-preview.html'), rendered.join('\n'));
process.exit(bad ? 1 : 0);
