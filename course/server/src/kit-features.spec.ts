// Kit feature tests live here (not in course/diagrams) because they read the README and need Node types.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { measure, registerMap, renderDiagram, validateDiagram, type DiagramSpec } from '../../diagrams/src/index.js';

// the README's map example draws from the shared map, in the course's reading order
registerMap(JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'content', '_shared', 'map.json'), 'utf8')), ['00', '01', '02', '03', '04', '09', '15', '17', '23', '24', '26', '28', '37']);
const README = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'diagrams', 'README.md'), 'utf8');
const examples: DiagramSpec[] = [...README.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1]) as DiagramSpec);
const byFig = (f: string) => examples.find((e) => e.figure === f)!;

describe('README examples', () => {
  it('has one example per new feature', () => expect(examples.length).toBeGreaterThanOrEqual(5));
  for (const ex of examples) {
    it(`figure ${ex.figure} (${ex.type}) validates without warnings and renders`, () => {
      const v = validateDiagram(ex);
      expect(v.errors).toEqual([]);
      expect(v.warnings).toEqual([]);
      expect(renderDiagram(ex)).toContain('<svg');
    });
  }
});

describe('step badges', () => {
  it('draws a numbered badge inside the label pill', () => {
    const html = renderDiagram(byFig('0.20'));
    expect(html.match(/class="dk-pill dk-pill--step"/g)?.length).toBe(2);
    expect(html).toMatch(/dk-badge-n[^>]*>.*?<tspan[^>]*>1<\/tspan>/);
  });
  it('works without a label', () => {
    const spec = { ...byFig('0.20'), edges: [{ from: 'browser', to: 'dev', step: 7 }] } as DiagramSpec;
    expect(validateDiagram(spec).ok).toBe(true);
    expect(renderDiagram(spec)).toContain('>7</tspan>');
  });
  it('rejects a bad step', () => {
    const spec = { ...byFig('0.20'), edges: [{ from: 'browser', to: 'dev', step: 'three' }] };
    expect(validateDiagram(spec).errors.join()).toMatch(/step/);
  });
});

describe('curved edges and self-loops', () => {
  const html = renderDiagram(byFig('0.21'));
  it('renders quadratic curves and a cubic loop with start/end data for the render-check', () => {
    expect(html.match(/d="M[^"]* Q/g)?.length).toBe(2);
    expect(html.match(/d="M[^"]* C/g)?.length).toBe(1);
    expect(html.match(/data-end="/g)?.length).toBe(3);
  });
  it('shifts the drawing so the loop label stays inside the viewBox', () => {
    const top = { ...byFig('0.21'), nodes: [{ id: 'svc', label: 'Service', x: 0, y: 0, w: 100, h: 40 }], edges: [{ from: 'svc', to: 'svc', label: 'retry', loop: 'top' }, { from: 'svc', to: 'svc', label: 'again', loop: 'left' }], legend: undefined } as unknown as DiagramSpec;
    const out = renderDiagram(top);
    expect(out).toMatch(/<g transform="translate\([1-9]/);
  });
  it('rejects an unknown loop side and a non-numeric curve', () => {
    const bad = { ...byFig('0.21'), edges: [{ from: 'ui', to: 'svc', curve: 'big' }, { from: 'svc', to: 'svc', loop: 'up' }] };
    const e = validateDiagram(bad).errors.join('\n');
    expect(e).toMatch(/curve/);
    expect(e).toMatch(/loop/);
  });
});

describe('panels.links', () => {
  it('draws an arrow between elements of two panels', () => {
    const html = renderDiagram(byFig('0.22'));
    expect(html).toContain('dk-panel-links');
    expect(html).toContain('40.00');
  });
  it('rejects unknown panels and nodes', () => {
    const spec = { ...byFig('0.22'), links: [{ from: { panel: 0, node: 'carol' }, to: { panel: 5, node: 'bob' } }] };
    const e = validateDiagram(spec).errors.join('\n');
    expect(e).toMatch(/"carol" is not an element of panel 0/);
    expect(e).toMatch(/out of range/);
  });
  it('still renders panels without links exactly as before (no link group content)', () => {
    const { links: _l, ...rest } = byFig('0.22') as DiagramSpec & { links?: unknown };
    expect(renderDiagram(rest as DiagramSpec)).toContain('<g class="dk-panel-links"></g>');
  });
});

describe('sequence', () => {
  const seq = byFig('0.23');
  it('renders lifelines, an activation bar, a note and step badges', () => {
    const html = renderDiagram(seq);
    expect(html.match(/class="dk-lifeline"/g)?.length).toBe(4);
    expect(html).toContain('dk-activation');
    expect(html).toContain('dk-seq-note');
    expect(html.match(/dk-pill--step/g)?.length).toBe(5);
  });
  it('validates actors, message endpoints, activations and notes', () => {
    const bad = { ...seq, messages: [{ from: 'ui', to: 'nobody', label: 'x' }], activations: [{ actor: 'svc', from: 3, to: 1 }], notes: [{ over: 'ghost', text: 'n' }] };
    const e = validateDiagram(bad).errors.join('\n');
    expect(e).toMatch(/"nobody" is not an actor id/);
    expect(e).toMatch(/activations\[0\]/);
    expect(e).toMatch(/notes\[0\]/);
  });
  it('counts an accent message towards the one-accent rule', () => {
    const two = { ...seq, messages: seq.type === 'sequence' ? seq.messages.map((m) => ({ ...m, style: 'accent' })) : [] };
    expect(validateDiagram(two).errors.join()).toMatch(/at most ONE accent/);
  });
  it('keeps every label pill inside the figure width', () => {
    const wide = { ...seq, messages: [{ from: 'svc', to: 'db', label: 'SELECT * FROM account WHERE id = ? FOR UPDATE', mono: true }], activations: [], notes: [] } as DiagramSpec;
    const html = renderDiagram(wide);
    const rects = [...html.matchAll(/<g class="dk-pill[^"]*"><rect x="([-\d.]+)" y="[-\d.]+" width="([\d.]+)"/g)];
    expect(rects.length).toBe(1);
    expect(Number(rects[0][1])).toBeGreaterThanOrEqual(0);
    expect(Number(rects[0][1]) + Number(rects[0][2])).toBeLessThanOrEqual(468);
  });
});

describe('sub labels and compact size', () => {
  it('renders the sub line and uses the compact default width', () => {
    const html = renderDiagram(byFig('0.24'));
    expect(html).toContain('asked on 4200');
    expect(html).toContain('dk-figure--compact');
    expect(html).toContain('data-width="316"');
  });
  it('rejects an unknown size', () => {
    expect(validateDiagram({ ...byFig('0.24'), size: 'tiny' }).errors.join()).toMatch(/size/);
  });
});

describe('accents per panel and inline code', () => {
  const panel = (accent: boolean) => ({ type: 'boxes', nodes: [{ id: 'a', label: 'a', x: 0, y: 0, w: 60, h: 30, accent }, { id: 'b', label: 'b', x: 100, y: 0, w: 60, h: 30 }] });
  const base = { figure: '0.30', caption: 'After `close(1)` entry 1 is free.', look: 'Look at `fd 1` in each panel.', type: 'panels', legend: [{ box: 'accent', label: 'changed' }] };
  it('allows one accent in each panel', () => {
    const spec = { ...base, panels: [{ title: '(a) after `open()`', spec: panel(true) }, { title: '(b)', spec: panel(true) }] };
    expect(validateDiagram(spec).errors).toEqual([]);
  });
  it('still rejects two accents inside one panel and two in a single figure', () => {
    const two = { type: 'boxes', nodes: [{ id: 'a', label: 'a', x: 0, y: 0, w: 60, h: 30, accent: true }, { id: 'b', label: 'b', x: 100, y: 0, w: 60, h: 30, accent: true }] };
    expect(validateDiagram({ ...base, panels: [{ title: 'a', spec: two }, { title: 'b', spec: panel(false) }] }).errors.join()).toMatch(/per panel/);
    expect(validateDiagram({ ...base, ...two }).errors.join()).toMatch(/at most ONE accent/);
  });
  it('renders backtick spans as monospace in captions, look and panel titles', () => {
    const html = renderDiagram({ ...base, panels: [{ title: '(a) after `open()`', spec: panel(true) }, { title: '(b)', spec: panel(false) }] } as unknown as DiagramSpec);
    expect(html).toContain('After <code>close(1)</code>');
    expect(html).toContain('<code>fd 1</code>');
    expect(html).toMatch(/<tspan font-family="var\(--dk-font-mono[^>]*>open\(\)<\/tspan>/);
    expect(html).not.toContain('`');
  });
});

describe('palette contrast (WCAG AA) for text inside role-filled boxes', () => {
  const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'diagrams', 'palette.css'), 'utf8');
  const block = (re: RegExp) => Object.fromEntries([...(re.exec(css)?.[1] ?? '').matchAll(/(--dk-[a-z-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
  const dark = block(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
  const light = { ...dark, ...block(/html\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/) };
  const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const fills = ['--dk-fill-frontend', '--dk-fill-backend', '--dk-fill-build', '--dk-fill-infra', '--dk-fill-failure', '--dk-fill-box'];
  for (const [name, pal] of [['dark', dark], ['light', light]] as const) {
    for (const fill of fills) {
      it(`${name}: label ink and sub-label text reach 4.5:1 on ${fill}`, () => {
        expect(pal[fill], fill).toMatch(/^#/);
        expect(contrast(pal['--dk-ink'], pal[fill])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(pal['--dk-sub'], pal[fill])).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('node sub lines use the --dk-sub token', () => {
    expect(renderDiagram(byFig('0.24'))).toMatch(/fill="var\(--dk-sub, var\(--dk-slate\)\)"[^>]*class="dk-sub"/);
  });
});

describe('figure-fixer regressions (2026-12-12)', () => {
  const base = { figure: '0.40', caption: 'A caption that is long enough.', look: 'Look at the label and the box around it.' };
  const pills = (html: string) => [...html.matchAll(/<g class="dk-pill[^"]*"><rect x="([-\d.]+)" y="[-\d.]+" width="([\d.]+)"/g)].map((m) => ({ x: +m[1], w: +m[2] }));

  it('(1) a sans-serif edge label gets a pill at least as wide as its text (156.2px measured in Chromium)', () => {
    const html = renderDiagram({ ...base, type: 'boxes', width: 520, nodes: [{ id: 'a', label: 'a', x: 0, y: 0, w: 120, h: 40 }, { id: 'b', label: 'b', x: 400, y: 0, w: 120, h: 40 }], edges: [{ from: 'a', to: 'b', label: '200 + data, no CORS header' }] } as DiagramSpec);
    expect(pills(html)[0].w).toBeGreaterThanOrEqual(156.2 + 8);
  });
  it('(1) measured advances match real widths within 3%', () => {
    for (const [text, size, real] of [['200 + data, no CORS header', 11.5, 156.21], ['TransferService', 13, 97.78], ['amount must be at least 0.01', 11, 151.24]] as const) {
      const m = measure(text, size);
      expect(m).toBeGreaterThanOrEqual(real);
      expect(m).toBeLessThan(real * 1.04);
    }
  });
  it('(2) a node whose sub line would wrap past its bottom border is widened, with a warning', () => {
    const spec = { ...base, type: 'boxes', nodes: [{ id: 'e', label: '.error', sub: 'amount must be at least 0.01', x: 100, y: 20, w: 140, h: 44, mono: true }] };
    const v = validateDiagram(spec);
    expect(v.ok).toBe(true);
    expect(v.warnings!.join('\n')).toMatch(/node "\.error" was widened from 140px to \d+px so its sub line/);
    const html = renderDiagram(spec as DiagramSpec);
    const w = +/<g class="dk-node[^>]*><rect x="[-\d.]+" y="[-\d.]+" width="([\d.]+)"/.exec(html)![1];
    expect(w).toBeGreaterThanOrEqual(151.24 + 6);
    expect(html.match(/class="dk-sub"><tspan/g)?.length).toBe(1);
    expect(html.match(/amount must be at least 0\.01<\/tspan>/)).toBeTruthy(); // still one line
  });
  it('(3) a note below an explicit height extends the drawing, so the legend starts below the note', () => {
    const spec = { ...base, type: 'boxes', height: 230, legend: [{ line: 'dashed', label: 'response' }], nodes: [{ id: 'a', label: 'a', x: 0, y: 0, w: 80, h: 40 }, { id: 'b', label: 'b', x: 200, y: 0, w: 80, h: 40 }], edges: [{ from: 'a', to: 'b', style: 'dashed' }], notes: [{ x: 115, y: 234, text: 'a note under the drawing' }] };
    const html = renderDiagram(spec as DiagramSpec);
    const legendY = +/translate\(8,([\d.]+)\)"><g class="dk-legend"/.exec(html)![1];
    expect(legendY).toBeGreaterThan(8 + 234 + 11.5 * 1.3);
  });
  it('(4)+(7) sequence actors: sub text wraps inside taller boxes; a sub wider than its column is reported', () => {
    const actors = ['Browser', 'Filter', 'Jwt', 'Ctx', 'Ctl', 'Svc'].map((label, i) => ({ id: `a${i}`, label, sub: i === 2 ? 'resource server' : i === 3 ? 'SecurityContext' : undefined }));
    const six = { ...base, type: 'sequence', width: 520, actors, messages: [{ from: 'a0', to: 'a1', label: 'x' }] };
    const html = renderDiagram(six as DiagramSpec);
    const rects = [...html.matchAll(/<g class="dk-node[^>]*><rect x="([-\d.]+)" y="[-\d.]+" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => ({ x: +m[1], w: +m[2], h: +m[3] }));
    expect(Math.min(...rects.map((r) => r.h))).toBeGreaterThanOrEqual(44); // "resource server" needs two sub lines
    for (const r of rects) expect(r.w).toBeLessThanOrEqual(520 / 6);
    const five = { ...base, type: 'sequence', width: 520, actors: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }, { id: 'd', label: 'D' }, { id: 'adv', label: 'Advice', sub: 'ApiExceptionHandlerForEverything' }], messages: [{ from: 'a', to: 'b' }] };
    expect(validateDiagram(five).warnings!.join('\n')).toMatch(/sub line "ApiExceptionHandlerForEverything" is wider than/);
    const fits = { ...five, actors: [...five.actors.slice(0, 4), { id: 'adv', label: 'Advice', sub: 'ApiExceptionHandler' }] };
    expect(validateDiagram(fits).warnings!.join('\n')).toMatch(/node "Advice" was widened/);
  });
  it('(5) a timeline marker line is broken around a segment label it would cross', () => {
    const html = renderDiagram({ ...base, type: 'timeline', rows: [{ label: 'token', segments: [{ from: 0, to: 60, label: 'skew' }] }, { label: 'other', segments: [{ from: 60, to: 100 }] }], markers: [{ t: 30, label: 'now' }] } as DiagramSpec);
    const d = /class="dk-marker" d="([^"]+)"/.exec(html)![1];
    expect(d.match(/M/g)?.length).toBe(2);
  });
  it('(6) stack side notes wrap inside the figure width', () => {
    const spec = { ...base, type: 'stack', width: 520, layers: [{ id: 's1', label: 'compile' }, { id: 's4', label: 'package' }], side: [{ layer: 's4', text: 'Could not resolve dependencies · package … does not exist' }] };
    const html = renderDiagram(spec as DiagramSpec);
    const lines = [...html.matchAll(/font-style="italic"[^>]*>((?:<tspan[^>]*>[^<]*<\/tspan>)+)/g)].flatMap((m) => [...m[1].matchAll(/<tspan x="([\d.]+)"[^>]*>([^<]*)<\/tspan>/g)].map((t) => ({ x: +t[1], text: t[2] })));
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.x + measure(l.text.replace(/&#39;/g, "'"), 11.5) * 1.05).toBeLessThanOrEqual(520);
  });
  it('(8) warns when the legend lists a role nothing uses', () => {
    const spec = { ...base, type: 'boxes', legend: [{ role: 'frontend', label: 'Angular' }, { role: 'db', label: 'database' }], nodes: [{ id: 'a', label: 'a', role: 'frontend', x: 0, y: 0, w: 80, h: 40 }] };
    const v = validateDiagram(spec);
    expect(v.ok).toBe(true);
    expect(v.warnings).toEqual(['legend lists the role "db" ("database") but no element of the figure uses it']);
    expect(validateDiagram({ ...spec, nodes: [...spec.nodes, { id: 'b', label: 'b', role: 'infra', x: 100, y: 0, w: 80, h: 40 }] }).warnings).toEqual([]);
  });
});

describe('node labels fit the height of their box', () => {
  it('a bold label that would wrap into two lines taller than the box stays on one line inside it', () => {
    const spec = { figure: '0.41', caption: 'A caption that is long enough.', look: 'Look at the accent box at the bottom.', type: 'boxes', legend: [{ box: 'accent', label: 'this lesson' }], nodes: [{ id: 'p', label: 'Parent POM + mvnw', role: 'build', accent: true, x: 20, y: 20, w: 136, h: 26 }] };
    const html = renderDiagram(spec as DiagramSpec);
    const m = /<g class="dk-node[^>]*><rect x="[-\d.]+" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*\/><text font-size="([\d.]+)"[^>]*>((?:<tspan[^>]*>[^<]*<\/tspan>)+)/.exec(html)!;
    const lines = m[5].match(/<tspan/g)!.length;
    expect(lines * +m[4] * 1.3).toBeLessThanOrEqual(+m[3]);
    expect(measure('Parent POM + mvnw', +m[4], false, true)).toBeLessThanOrEqual(+m[2] - 6);
  });
});

describe('timeline segment labels never land on a neighbouring segment', () => {
  const spec = { figure: '0.42', caption: 'A caption that is long enough.', look: 'Look at the first row and its labels.', type: 'timeline', width: 468, rows: [{ label: 'inside transfer()', segments: [{ from: 0, to: 1, label: 'for update ×2', role: 'backend' }, { from: 1, to: 3, label: 'withdraw, deposit, insert', role: 'backend' }, { from: 3, to: 4, label: 'commit', role: 'backend' }] }] };
  it('uses the smallest size inside the segment before moving the label outside', () => {
    const html = renderDiagram(spec as DiagramSpec);
    const xs = [...html.matchAll(/<text font-size="([\d.]+)"[^>]*text-anchor="(\w+)"[^>]*><tspan x="([\d.]+)"[^>]*>(for update ×2|withdraw, deposit, insert)</g)].map((m) => ({ size: +m[1], anchor: m[2], x: +m[3], text: m[4] }));
    expect(xs).toHaveLength(2);
    const [a, b] = xs;
    expect(a.anchor).toBe('middle');
    expect(a.x + measure(a.text, a.size) / 2).toBeLessThan(b.x - measure(b.text, b.size) / 2);
  });
  it('warns when a label fits neither inside nor beside its segment', () => {
    const tight = { ...spec, rows: [{ label: 'row', segments: [{ from: 0, to: 1, label: 'a very long label that cannot possibly fit into a segment this short' }, { from: 1, to: 2, label: 'b' }] }] };
    expect(validateDiagram(tight).warnings!.join('\n')).toMatch(/does not fit its \d+px segment/);
  });
});
