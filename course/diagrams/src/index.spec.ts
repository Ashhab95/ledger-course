import { describe, expect, it } from 'vitest';
import { renderDiagram, renderDiagramSafe, validateDiagram, type DiagramSpec } from './index.js';
import { measure, wrap } from './text.js';

const boxes: DiagramSpec = {
  figure: '1.1',
  caption: 'Two boxes and one labelled arrow.',
  look: 'Look at the arrow label: it sits on a pill.',
  type: 'boxes',
  width: 400,
  legend: [{ role: 'frontend', label: 'Angular' }, { role: 'backend', label: 'Spring' }],
  nodes: [
    { id: 'a', label: 'Angular', role: 'frontend', x: 10, y: 10, w: 120, h: 40 },
    { id: 'b', label: 'Spring', role: 'backend', x: 250, y: 10, w: 120, h: 40, accent: true },
  ],
  edges: [{ from: 'a', to: 'b', label: 'GET /api/accounts', mono: true }],
};

describe('validateDiagram', () => {
  it('accepts a complete spec', () => {
    expect(validateDiagram(boxes)).toMatchObject({ ok: true, errors: [] });
  });
  it('requires figure, caption and a "Look at" paragraph', () => {
    const r = validateDiagram({ ...boxes, figure: 'x', caption: '', look: 'Notice the arrow.' });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/figure/);
    expect(r.errors.join('\n')).toMatch(/caption/);
    expect(r.errors.join('\n')).toMatch(/Look at/);
  });
  it('requires a legend when more than one role is used', () => {
    const r = validateDiagram({ ...boxes, legend: undefined });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/legend is required/);
  });
  it('allows at most one accent element per figure', () => {
    const r = validateDiagram({ ...boxes, edges: [{ from: 'a', to: 'b', style: 'accent' }] });
    expect(r.errors.join('\n')).toMatch(/at most ONE accent element per figure \(found 2/);
  });
  it('rejects edges to unknown nodes', () => {
    const r = validateDiagram({ ...boxes, edges: [{ from: 'a', to: 'zzz' }] });
    expect(r.errors.join()).toMatch(/not a node id/);
  });
  it('validates nested panel specs', () => {
    const r = validateDiagram({
      figure: '2.1', caption: 'c', look: 'Look at it.', type: 'panels',
      panels: [{ title: 't1', spec: { type: 'boxes', nodes: [] } }, { title: 't2', spec: { type: 'compare' } }],
    });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/panels\[0\].spec: boxes needs a non-empty nodes/);
    expect(r.errors.join('\n')).toMatch(/nested compare is not allowed/);
  });
});

describe('renderDiagram', () => {
  it('returns a <figure> with svg, numbered caption and bolded "Look at"', () => {
    const html = renderDiagram(boxes);
    expect(html.startsWith('<figure class="dk-figure dk-figure--boxes"')).toBe(true);
    expect(html).toContain('<svg class="dk-svg dk-svg--boxes"');
    expect(html).toContain('<span class="dk-figno">Figure 1.1</span>');
    expect(html).toContain('<p class="dk-look"><strong>Look at</strong> the arrow label');
    expect(html).toContain('fill="var(--dk-fill-frontend)"');
    expect(html).toContain('marker-end="url(#dk-1-1-arrow-primary)"');
  });
  it('is deterministic', () => {
    expect(renderDiagram(boxes)).toBe(renderDiagram(boxes));
  });
  it('draws edge labels after nodes so pills are never hidden', () => {
    const html = renderDiagram(boxes, { bare: true });
    expect(html.lastIndexOf('class="dk-pill"')).toBeGreaterThan(html.lastIndexOf('class="dk-node'));
  });
  it('renders every layout type', () => {
    const specs: DiagramSpec[] = [
      { figure: '1.2', caption: 'c', look: 'Look at x.', type: 'stack', layers: [{ label: 'A' }, { label: 'B' }], arrows: [{ from: 'A', to: 'B', label: 'calls' }] },
      { figure: '1.3', caption: 'c', look: 'Look at x.', type: 'timeline', rows: [{ label: 'r', segments: [{ from: 0, to: 2, label: 's' }] }], ticks: [0, 1, 2], markers: [{ t: 1, label: 'm' }] },
      { figure: '1.4', caption: 'c', look: 'Look at x.', type: 'tree', root: { label: 'root', children: [{ label: 'a' }, { label: 'b', children: [{ label: 'c' }] }] } },
      { figure: '1.5', caption: 'c', look: 'Look at x.', type: 'panels', panels: [{ title: 'p1', spec: { type: 'stack', layers: [{ label: 'A' }, { label: 'B' }] } }, { title: 'p2', spec: { type: 'stack', layers: [{ label: 'A' }, { label: 'B' }] } }] },
      { figure: '1.6', caption: 'c', look: 'Look at x.', type: 'compare', left: { title: 'l', spec: { type: 'tree', root: { label: 'x' } } }, right: { title: 'r', spec: { type: 'tree', root: { label: 'y' } } }, verdict: 'v' },
    ];
    for (const s of specs) {
      const html = renderDiagram(s);
      expect(html).toContain(`dk-svg--${s.type}`);
      expect(html).toContain('viewBox="0 0 ');
    }
  });
  it('renderDiagramSafe turns invalid specs into an error box', () => {
    const { html, result } = renderDiagramSafe({ type: 'boxes' });
    expect(result.ok).toBe(false);
    expect(html).toContain('class="dk-error"');
  });
});

describe('text metrics', () => {
  it('estimates sans widths within a few percent of the calibrated values', () => {
    // calibrated against Inter Variable in Chromium (see P3-NOTES.md)
    // SF Pro Text in Chromium measured 151.3px at 13px for this string (see P3-NOTES.md)
    expect(measure('TransferForm component', 13)).toBeGreaterThan(145);
    expect(measure('TransferForm component', 13)).toBeLessThan(165);
    expect(measure('POST /transfers + JWT', 12, true)).toBeCloseTo(21 * 12 * 0.61, 1);
  });
  it('wraps on words and honours explicit line breaks', () => {
    expect(wrap('one two three four', 60, 12.5)).toEqual(['one two', 'three four']);
    expect(wrap('a\\nb', 500, 12.5)).toEqual(['a', 'b']);
  });
});
