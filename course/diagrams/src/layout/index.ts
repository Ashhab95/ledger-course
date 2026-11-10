import type { CompareSpec, DiagramSpec, PanelsSpec, SubSpec } from '../types.js';
import { FONT, fmt, measure, wrap } from '../text.js';
import { type Body, type Ctx, rule, textLines, translate } from '../svg.js';
import { layoutBoxes } from './boxes.js';
import { layoutStack } from './stack.js';
import { layoutTimeline } from './timeline.js';
import { layoutTree } from './tree.js';

/** Fits the lesson column at both breakpoints (≈540px at 1440, ≈487px at 1024; the SVG adds 2×8px margins → 484px) without ever scaling text down. */
export const DEFAULT_WIDTH = 468;

/** Lay out any spec (including sub-specs inside panels/compare) at the given width. */
export function layoutAny(spec: DiagramSpec | SubSpec, ctx: Ctx, width: number): Body {
  switch (spec.type) {
    case 'boxes': return layoutBoxes(spec as never, ctx, width);
    case 'stack': return layoutStack(spec as never, ctx, width);
    case 'timeline': return layoutTimeline(spec as never, ctx, width);
    case 'tree': return layoutTree(spec as never, ctx, width);
    case 'panels': return layoutPanels(spec as PanelsSpec, ctx, width);
    case 'compare': return layoutCompare(spec as CompareSpec, ctx, width);
    default: throw new Error(`Unknown diagram type ${(spec as { type?: string }).type}`);
  }
}

/** Fit a child body into `w` px by uniform scaling (only ever scales down). */
function fit(child: Body, w: number): Body {
  if (child.w <= w) return child;
  const s = w / child.w;
  return { body: `<g transform="scale(${fmt(s)})">${child.body}</g>`, w, h: child.h * s };
}

const TITLE_H = 24;
const GAP = 24;

/** `panels`: the same picture at t=1,2,3 (or before/after) laid out in a row that wraps. */
export function layoutPanels(spec: PanelsSpec, ctx: Ctx, width: number): Body {
  const n = spec.panels.length;
  const cols = Math.max(1, Math.min(n, spec.columns ?? (n <= 3 ? n : 2)));
  const colW = (width - (cols - 1) * GAP) / cols;
  const parts: string[] = [];
  let y = 0;
  for (let r = 0; r < Math.ceil(n / cols); r++) {
    const rowPanels = spec.panels.slice(r * cols, r * cols + cols);
    const bodies = rowPanels.map((p) => fit(layoutAny({ ...p.spec, width: colW } as SubSpec, ctx, colW), colW));
    const rowH = Math.max(...bodies.map((b) => b.h));
    rowPanels.forEach((p, i) => {
      const x = i * (colW + GAP);
      parts.push(textLines(x, y + TITLE_H / 2, [p.title], { size: FONT.title, anchor: 'start', weight: 600 }));
      parts.push(translate(x, y + TITLE_H, bodies[i].body, 'dk-panel'));
      if (i > 0) parts.push(rule(x - GAP / 2, y + 4, x - GAP / 2, y + TITLE_H + rowH, true));
    });
    y += TITLE_H + rowH + (r < Math.ceil(n / cols) - 1 ? GAP : 0);
  }
  return { body: parts.join(''), w: width, h: y };
}

/** `compare`: side-by-side pair with a divider and an optional verdict line. */
export function layoutCompare(spec: CompareSpec, ctx: Ctx, width: number): Body {
  const colW = (width - GAP) / 2;
  const left = fit(layoutAny({ ...spec.left.spec, width: colW } as SubSpec, ctx, colW), colW);
  const right = fit(layoutAny({ ...spec.right.spec, width: colW } as SubSpec, ctx, colW), colW);
  const rowH = Math.max(left.h, right.h);
  const parts: string[] = [];
  parts.push(textLines(0, TITLE_H / 2, [spec.left.title], { size: FONT.title, anchor: 'start', weight: 600 }));
  parts.push(textLines(colW + GAP, TITLE_H / 2, [spec.right.title], { size: FONT.title, anchor: 'start', weight: 600 }));
  parts.push(translate(0, TITLE_H, left.body, 'dk-panel'));
  parts.push(translate(colW + GAP, TITLE_H, right.body, 'dk-panel'));
  parts.push(rule(colW + GAP / 2, 4, colW + GAP / 2, TITLE_H + rowH, true));
  let h = TITLE_H + rowH;
  if (spec.verdict) {
    const lines = wrap(spec.verdict, width - 20, FONT.label);
    h += 14;
    parts.push(textLines(width / 2, h + (lines.length * FONT.label * 1.3) / 2, lines, { size: FONT.label, weight: 600, fill: 'var(--dk-ink)' }));
    h += lines.length * FONT.label * 1.3 + 4;
  }
  void measure;
  return { body: parts.join(''), w: width, h };
}
