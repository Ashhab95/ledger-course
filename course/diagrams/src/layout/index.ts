import type { CompareSpec, DiagramSpec, PanelsSpec, Point, SubSpec } from '../types.js';
import { FONT, fmt, measure, wrap } from '../text.js';
import { type Body, type Ctx, type Rect, curveControl, curvedEdge, edge, portTowards, rule, textLines, translate } from '../svg.js';
import { layoutBoxes } from './boxes.js';
import { layoutSequence } from './sequence.js';
import { layoutStack } from './stack.js';
import { layoutTimeline } from './timeline.js';
import { layoutTree } from './tree.js';

/** Fits the lesson column at both breakpoints (≈540px at 1440, ≈487px at 1024; the SVG adds 2×8px margins → 484px) without ever scaling text down. */
export const DEFAULT_WIDTH = 468;
/** Default width of a `"size": "compact"` figure (small inline figure between two paragraphs). */
export const COMPACT_WIDTH = 300;

/** Lay out any spec (including sub-specs inside panels/compare) at the given width. */
export function layoutAny(spec: DiagramSpec | SubSpec, ctx: Ctx, width: number): Body {
  switch (spec.type) {
    case 'boxes': return layoutBoxes(spec as never, ctx, width);
    case 'stack': return layoutStack(spec as never, ctx, width);
    case 'timeline': return layoutTimeline(spec as never, ctx, width);
    case 'tree': return layoutTree(spec as never, ctx, width);
    case 'sequence': return layoutSequence(spec as never, ctx, width);
    case 'panels': return layoutPanels(spec as PanelsSpec, ctx, width);
    case 'compare': return layoutCompare(spec as CompareSpec, ctx, width);
    default: throw new Error(`Unknown diagram type ${(spec as { type?: string }).type}`);
  }
}

/** Fit a child body into `w` px by uniform scaling (only ever scales down). */
function fit(child: Body, w: number): Body & { scale: number } {
  if (child.w <= w) return { ...child, scale: 1 };
  const s = w / child.w;
  return { body: `<g transform="scale(${fmt(s)})">${child.body}</g>`, w, h: child.h * s, anchors: child.anchors, scale: s };
}

const TITLE_H = 24;
const GAP = 24;

/** `panels`: the same picture at t=1,2,3 (or before/after) laid out in a row that wraps; `links` draw arrows between panels. */
export function layoutPanels(spec: PanelsSpec, ctx: Ctx, width: number): Body {
  const n = spec.panels.length;
  const cols = Math.max(1, Math.min(n, spec.columns ?? (n <= 3 ? n : 2)));
  const colW = (width - (cols - 1) * GAP) / cols;
  const parts: string[] = [];
  const placed: Array<Map<string, Rect>> = [];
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
      const sc = bodies[i].scale;
      placed.push(new Map([...(bodies[i].anchors ?? [])].map(([k, a]) => [k, { x: x + a.x * sc, y: y + TITLE_H + a.y * sc, w: a.w * sc, h: a.h * sc }])));
    });
    y += TITLE_H + rowH + (r < Math.ceil(n / cols) - 1 ? GAP : 0);
  }
  // arrows between panels, drawn over everything
  const labels: string[] = [];
  const extents: Rect[] = [];
  const linkParts: string[] = [];
  for (const l of spec.links ?? []) {
    const a = placed[l.from.panel]?.get(l.from.node), b = placed[l.to.panel]?.get(l.to.node);
    if (!a || !b) { ctx.issues.push(`panels link ${l.from.panel}:${l.from.node} → ${l.to.panel}:${l.to.node} could not be resolved and was skipped`); continue; }
    const ca: Point = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, cb: Point = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const o = { style: l.style, dir: l.dir, label: l.label, mono: l.mono, step: l.step, extentsOut: extents } as const;
    if (l.curve) {
      const c = curveControl(ca, cb, l.curve);
      const s0 = portTowards(a, c), e0 = portTowards(b, c);
      linkParts.push(curvedEdge(ctx, s0, e0, l.curve, o, labels));
    } else {
      linkParts.push(edge(ctx, [portTowards(a, cb), portTowards(b, ca)], o, labels));
    }
  }
  let minX = 0, minY = 0, maxX = width, maxY = y;
  for (const r of extents) { minX = Math.min(minX, r.x - 2); minY = Math.min(minY, r.y - 2); maxX = Math.max(maxX, r.x + r.w + 2); maxY = Math.max(maxY, r.y + r.h + 2); }
  let body = parts.join('') + `<g class="dk-panel-links">${linkParts.join('')}${labels.join('')}</g>`;
  if (minX < 0 || minY < 0) body = translate(-minX, -minY, body);
  return { body, w: maxX - minX, h: maxY - minY };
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
