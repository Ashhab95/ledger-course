// Kit feature tests live here (not in course/diagrams) because they read the README and need Node types.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderDiagram, validateDiagram, type DiagramSpec } from '../../diagrams/src/index.js';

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
