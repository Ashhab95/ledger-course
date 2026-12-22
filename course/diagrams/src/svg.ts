/** SVG primitives shared by every layout: nodes, labelled edges with pill labels, groups, notes, legend, markers. */
import type { EdgeDir, EdgeStyle, LegendItem, NodeState, Point, Role } from './types.js';
import { FONT, ITALIC, esc, fmt, measure, wrap } from './text.js';

export interface Ctx {
  /** Unique id prefix for this figure (markers). */
  id: string;
  /** Marker styles actually used, emitted in <defs>. */
  markers: Set<EdgeStyle>;
  /** Layout diagnostics (label wider than its box, pill wider than its edge …) — surfaced by validateDiagram. */
  issues: string[];
}

export interface Body {
  body: string;
  w: number;
  h: number;
  /** Rectangles of addressable elements (boxes node ids, stack layer ids/labels, sequence actor ids) in body coordinates — used by `panels.links`. */
  anchors?: Map<string, Rect>;
}

export interface Rect { x: number; y: number; w: number; h: number }

export const SANS = 'var(--dk-font-sans, -apple-system, BlinkMacSystemFont, system-ui, Inter, sans-serif)';
export const MONO = 'var(--dk-font-mono, ui-monospace, "SF Mono", Menlo, "JetBrains Mono", monospace)';

export function newCtx(prefix: string): Ctx {
  return { id: prefix.replace(/[^a-zA-Z0-9_-]/g, '-'), markers: new Set(), issues: [] };
}

export function normRole(role?: string): Role | undefined {
  if (!role) return undefined;
  const r = role.toLowerCase();
  if (r === 'tooling' || r === 'nx' || r === 'maven') return 'build';
  if (r === 'db' || r === 'database' || r === 'files') return 'infra';
  if (r === 'error' || r === 'errors') return 'failure';
  return r as Role;
}

export function fillFor(role?: Role): string {
  switch (normRole(role)) {
    case 'frontend': return 'var(--dk-fill-frontend)';
    case 'backend': return 'var(--dk-fill-backend)';
    case 'build': return 'var(--dk-fill-build)';
    case 'infra': return 'var(--dk-fill-infra)';
    case 'failure': return 'var(--dk-fill-failure)';
    default: return 'var(--dk-fill-box)';
  }
}

export function strokeFor(style: EdgeStyle = 'primary'): string {
  switch (style) {
    case 'accent': return 'var(--dk-accent)';
    case 'muted':
    case 'dashed': return 'var(--dk-slate)';
    default: return 'var(--dk-ink)';
  }
}

export function markerId(ctx: Ctx, style: EdgeStyle): string {
  ctx.markers.add(style);
  return `${ctx.id}-arrow-${style}`;
}

export function defs(ctx: Ctx): string {
  if (ctx.markers.size === 0) return '';
  const m = [...ctx.markers].map((style) =>
    `<marker id="${ctx.id}-arrow-${style}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0.5,0.8 L9.2,5 L0.5,9.2 z" fill="${strokeFor(style)}"/></marker>`);
  return `<defs>${m.join('')}</defs>`;
}

export interface TextOpts {
  size?: number;
  mono?: boolean;
  anchor?: 'start' | 'middle' | 'end';
  fill?: string;
  weight?: number | string;
  italic?: boolean;
  /** Vertical anchor: 'middle' centres the block on y; 'top' starts at y (first baseline below y). */
  valign?: 'middle' | 'top';
  letterSpacing?: string;
  cls?: string;
  upper?: boolean;
}

/** A block of text lines centred (or top-aligned) at (x, y). Returns markup. */
export function textLines(x: number, y: number, lines: string[], o: TextOpts = {}): string {
  const size = o.size ?? FONT.label;
  const lh = size * 1.3;
  const n = lines.length;
  const first = o.valign === 'top' ? y + size : y - ((n - 1) * lh) / 2;
  const attrs = [
    `font-size="${fmt(size)}"`,
    `font-family="${o.mono ? MONO : SANS}"`,
    `text-anchor="${o.anchor ?? 'middle'}"`,
    `fill="${o.fill ?? 'var(--dk-ink)'}"`,
    `dominant-baseline="central"`,
    o.weight ? `font-weight="${o.weight}"` : '',
    o.italic ? `font-style="italic"` : '',
    o.letterSpacing ? `letter-spacing="${o.letterSpacing}"` : '',
    o.cls ? `class="${o.cls}"` : '',
  ].filter(Boolean).join(' ');
  // `backtick` spans render in monospace (captions, notes, panel titles, any label); a span may continue across wrapped lines
  let code = false;
  const rich = (ln: string): string => {
    if (o.mono || !lines.some((l) => l.includes('`'))) return esc(o.upper ? ln.toUpperCase() : ln);
    return ln.split('`').map((part, k) => {
      if (k > 0) code = !code;
      if (!part) return '';
      return code ? `<tspan font-family="${MONO}" font-size="${fmt(Math.max(FONT.tiny, size - 0.5))}">${esc(part)}</tspan>` : esc(o.upper ? part.toUpperCase() : part);
    }).join('');
  };
  const t = lines.map((ln, i) => `<tspan x="${fmt(x)}" y="${fmt(first + i * lh)}">${rich(ln)}</tspan>`).join('');
  return `<text ${attrs}>${t}</text>`;
}

export interface NodeOpts extends Rect {
  /** When given, layout problems are recorded on ctx.issues. */
  ctx?: Ctx;
  label: string;
  sub?: string;
  role?: Role;
  mono?: boolean;
  accent?: boolean;
  state?: NodeState;
  dashed?: boolean;
  rx?: number;
  id?: string;
  /** Widest the box may be auto-widened to (layouts with fixed columns, e.g. sequence actors). */
  maxW?: number;
}

/** A role-filled box with a 1px ink outline and a centred (wrapped) label. */
export function node(input: NodeOpts): string {
  let o = input;
  const muted = o.state === 'muted';
  const fill = muted ? 'var(--dk-fill-box)' : fillFor(o.role);
  let stroke = 'var(--dk-ink)';
  let sw = 1;
  let dash = o.dashed ? ' stroke-dasharray="4 3"' : '';
  if (o.accent || o.state === 'current') { stroke = 'var(--dk-accent)'; sw = 1.75; }
  if (o.state === 'active') { stroke = 'var(--dk-active)'; sw = 1.5; dash = ' stroke-dasharray="5 3"'; }
  if (muted) { stroke = 'var(--dk-rule)'; }
  const textFill = muted ? 'var(--dk-slate)' : 'var(--dk-ink)';
  const pad = 10;
  const bold = !!(o.accent || o.state === 'current');
  let size: number = FONT.label;
  let lines = wrap(o.label, o.w - pad, size, o.mono);
  if (lines.length > 2 || lines.some((l) => measure(l, size, o.mono, bold) > o.w - pad)) {
    size = FONT.small; // never below 11px
    lines = wrap(o.label, o.w - 8, size, o.mono);
  }
  // the label must fit the box's HEIGHT too: two lines that spill past the top and bottom borders are worse than one
  // line in the smaller size, or one line in a box that is widened (below, with a warning)
  const fitsHeight = (n: number, sz: number) => n * sz * 1.3 <= o.h - 3 - (o.sub ? FONT.tiny * 1.3 + 2 : 0);
  if (lines.length > 1 && !fitsHeight(lines.length, size)) {
    const small = wrap(o.label, o.w - 8, FONT.small, o.mono);
    if (fitsHeight(small.length, FONT.small) && small.every((l) => measure(l, FONT.small, o.mono, bold) <= o.w - 6)) { size = FONT.small; lines = small; }
    else {
      const one = [o.label.replace(/\\n|\n/g, ' ')];
      if (measure(one[0], FONT.small, o.mono, bold) <= o.w - 6) { size = FONT.small; lines = one; }
      else lines = one; // too wide even in the small size: the widening step below makes room
    }
  }
  const widest = Math.max(...lines.map((l) => measure(l, size, o.mono, bold)));
  if (widest > o.w - 6) {
    // never let a label spill out of its box: widen symmetrically (the render-check reports any resulting overlap)
    const extra = Math.ceil(widest + 10 - o.w);
    o.ctx?.issues.push(`node "${o.label}" was widened from ${o.w}px to ${o.w + extra}px to fit its label${o.mono ? ' (mono)' : ''}${bold ? ' (bold)' : ''} — set w ≥ ${o.w + extra} in the spec`);
    o = { ...o, x: o.x - extra / 2, w: o.w + extra };
  }
  let subLines = o.sub ? wrap(o.sub, o.w - 8, FONT.tiny, false) : [];
  if (subLines.length) {
    // the sub line(s) must fit INSIDE the box: first widen the box until the sub text needs no more lines than there is
    // room for (and no single word is wider than the box), then, as a last resort, grow the box's height
    const room = Math.max(1, Math.floor((o.h - 3 - lines.length * size * 1.3 - 2) / (FONT.tiny * 1.3)));
    const fits = (w: number) => { const l = wrap(o.sub!, w - 8, FONT.tiny, false); return l.length <= room && l.every((x) => measure(x, FONT.tiny) <= w - 6); };
    if (!fits(o.w)) {
      const max = o.maxW ?? Math.max(o.w, measure(o.sub!, FONT.tiny) + 12);
      let w = o.w;
      while (w < max && !fits(w)) w += 4;
      w = Math.min(w, max);
      if (w > o.w) {
        o.ctx?.issues.push(`node "${o.label}" was widened from ${Math.round(o.w)}px to ${Math.round(w)}px so its sub line "${o.sub}" fits inside it — set w ≥ ${Math.ceil(w)} (or h ≥ ${Math.ceil(lines.length * size * 1.3 + subLines.length * FONT.tiny * 1.3 + 10)}) in the spec`);
        o = { ...o, x: o.x - (w - o.w) / 2, w };
      }
      subLines = wrap(o.sub!, o.w - 8, FONT.tiny, false);
      if (subLines.some((x) => measure(x, FONT.tiny) > o.w - 6)) o.ctx?.issues.push(`node "${o.label}": the sub line "${o.sub}" is wider than the ${Math.round(o.w)}px the box can have here — shorten it or break it into words`);
    }
    const need = lines.length * size * 1.3 + subLines.length * FONT.tiny * 1.3 + 2 + 3; // 1.5px clear of each border
    if (need > o.h) {
      o.ctx?.issues.push(`node "${o.label}" was made ${Math.ceil(need)}px tall (spec: ${Math.round(o.h)}px) so its ${subLines.length}-line sub text stays inside it — set h ≥ ${Math.ceil(need)} in the spec`);
      o = { ...o, y: o.y - (need - o.h) / 2, h: need };
    }
  }
  const total = lines.length * size * 1.3 + (subLines.length ? subLines.length * FONT.tiny * 1.3 + 2 : 0);
  const cy = o.y + o.h / 2;
  const labelCy = cy - total / 2 + (lines.length * size * 1.3) / 2;
  const subCy = labelCy + (lines.length * size * 1.3) / 2 + 2 + (subLines.length * FONT.tiny * 1.3) / 2;
  const cls = ['dk-node', o.role ? `dk-role-${normRole(o.role)}` : '', o.state ? `dk-node--${o.state}` : '', o.accent || o.state === 'current' ? 'dk-node--accent' : ''].filter(Boolean).join(' ');
  return `<g class="${cls}"${o.id ? ` data-node="${esc(o.id)}"` : ''}>` +
    `<rect x="${fmt(o.x)}" y="${fmt(o.y)}" width="${fmt(o.w)}" height="${fmt(o.h)}" rx="${o.rx ?? 3}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>` +
    textLines(o.x + o.w / 2, labelCy, lines, { size, mono: o.mono, fill: textFill, weight: o.accent || o.state === 'current' ? 600 : 500 }) +
    (subLines.length ? textLines(o.x + o.w / 2, subCy, subLines, { size: FONT.tiny, fill: 'var(--dk-sub, var(--dk-slate))', cls: 'dk-sub' }) : '') +
    `</g>`;
}

/** Diameter of a numbered step badge (its numeral is 11px, the kit's minimum). */
export const BADGE = 17;

export interface PillOpts { mono?: boolean; size?: number; fill?: string; step?: number | string; badgeFill?: string; /** Extra horizontal padding (px per side) so lines passing behind the pill do not hug its text. */ pad?: number }

/** Geometry of a label pill centred at (cx, cy). With `step`, a numbered badge sits at the pill's left end (or is the whole pill when there is no text). */
export function pillBox(cx: number, cy: number, text: string | undefined, o: PillOpts = {}): Rect & { lines: string[]; size: number; badge: boolean } {
  const size = o.size ?? FONT.small;
  const badge = o.step !== undefined && o.step !== null && String(o.step) !== '';
  const lines = text ? wrap(text, 260, size, o.mono) : [];
  const textW = lines.length ? Math.max(...lines.map((l) => measure(l, size, o.mono))) : 0;
  const w = (lines.length ? textW + 10 + 2 * (o.pad ?? 0) : 0) + (badge ? BADGE + (lines.length ? 3 : 2) : 0);
  const h = Math.max(lines.length * size * 1.3 + 4, badge ? BADGE + 2 : 0);
  return { x: cx - w / 2, y: cy - h / 2, w, h, lines, size, badge };
}

/** Label on a background pill (so it never collides with the line it sits on), optionally led by a numbered step badge. */
export function pill(cx: number, cy: number, text: string | undefined, o: PillOpts = {}): string {
  const { w, h, lines, size, badge } = pillBox(cx, cy, text, o);
  const x = cx - w / 2;
  let inner = `<rect x="${fmt(x)}" y="${fmt(cy - h / 2)}" width="${fmt(w)}" height="${fmt(h)}" rx="${badge && !lines.length ? fmt(h / 2) : 3}" fill="var(--dk-bg)"/>`;
  let textCx = cx;
  if (badge) {
    const bx = x + 1 + BADGE / 2;
    const bf = o.badgeFill ?? 'var(--dk-ink)';
    inner += `<circle class="dk-badge" cx="${fmt(bx)}" cy="${fmt(cy)}" r="${fmt(BADGE / 2)}" fill="${bf}"/>` +
      textLines(bx, cy + 0.5, [String(o.step)], { size: FONT.tiny, fill: 'var(--dk-bg)', weight: 700, cls: 'dk-badge-n' });
    textCx = x + BADGE + 3 + (w - BADGE - 3) / 2 - 1;
  }
  if (lines.length) inner += textLines(textCx, cy, lines, { size, mono: o.mono, fill: o.fill ?? 'var(--dk-ink)' });
  return `<g class="dk-pill${badge ? ' dk-pill--step' : ''}">${inner}</g>`;
}

export function pointAt(pts: Point[], frac: number): Point {
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    segs.push(d);
    total += d;
  }
  if (total === 0) return pts[0];
  let target = total * Math.min(1, Math.max(0, frac));
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const t = segs[i] === 0 ? 0 : target / segs[i];
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
    }
    target -= segs[i];
  }
  return pts[pts.length - 1];
}

export interface EdgeOpts {
  style?: EdgeStyle;
  dir?: EdgeDir;
  label?: string;
  mono?: boolean;
  labelPos?: number;
  labelOffset?: Point;
  /** Shorten the path at each end by this many px (room for arrowheads). */
  inset?: number;
  /** Receives the label pill's rectangle (for layout extents / collision checks). */
  extentsOut?: Rect[];
  /** Numbered step badge shown with (or instead of) the label. */
  step?: number | string;
  /** Force the label pill off the line: 'above' lifts it over a horizontal run. */
  place?: 'on' | 'above';
}

function labelFill(style: EdgeStyle): string {
  return style === 'accent' ? 'var(--dk-accent)' : style === 'primary' ? 'var(--dk-ink)' : 'var(--dk-slate)';
}

function edgePath(ctx: Ctx, d: string, style: EdgeStyle, dir: EdgeDir, start: Point, end: Point): string {
  const stroke = strokeFor(style);
  const sw = style === 'accent' ? 1.5 : 1;
  const dash = style === 'dashed' ? ' stroke-dasharray="5 3"' : '';
  const mEnd = dir !== 'none' ? ` marker-end="url(#${markerId(ctx, style)})"` : '';
  const mStart = dir === 'both' ? ` marker-start="url(#${markerId(ctx, style)})"` : '';
  return `<path class="dk-edge dk-edge--${style}" d="${d}" data-start="${fmt(start.x)},${fmt(start.y)}" data-end="${fmt(end.x)},${fmt(end.y)}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}${mEnd}${mStart} stroke-linejoin="round" stroke-linecap="round"/>`;
}

/**
 * A curved edge: a quadratic Bézier from `a` to `b` whose peak sits `bend` px to the left of the direction of travel
 * (negative = to the right). The label pill sits on the curve at `labelPos`.
 */
export function curvedEdge(ctx: Ctx, a: Point, b: Point, bend: number, o: EdgeOpts = {}, labelsOut?: string[]): string {
  const style = o.style ?? 'primary';
  const dir = o.dir ?? 'fwd';
  const c = curveControl(a, b, bend);
  const d = `M${fmt(a.x)},${fmt(a.y)} Q${fmt(c.x)},${fmt(c.y)} ${fmt(b.x)},${fmt(b.y)}`;
  let out = edgePath(ctx, d, style, dir, a, b);
  if (o.label || o.step !== undefined) {
    const t = o.labelPos ?? 0.5;
    const at = { x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y };
    const dx = o.labelOffset?.x ?? 0, dy = o.labelOffset?.y ?? 0;
    const po = { mono: o.mono, fill: labelFill(style), step: o.step, badgeFill: style === 'accent' ? 'var(--dk-accent)' : undefined };
    const box = pillBox(at.x + dx, at.y + dy, o.label, po);
    const label = pill(at.x + dx, at.y + dy, o.label, po);
    if (labelsOut) labelsOut.push(label); else out += label;
    if (o.extentsOut) o.extentsOut.push({ x: box.x, y: box.y, w: box.w, h: box.h });
  }
  if (o.extentsOut) { const peak = { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 }; o.extentsOut.push({ x: peak.x - 1, y: peak.y - 1, w: 2, h: 2 }); }
  return out;
}

/** Control point of the quadratic curve a→b with a peak offset of `bend` px. */
export function curveControl(a: Point, b: Point, bend: number): Point {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // left normal of the direction of travel (SVG y grows downwards)
  const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len;
  return { x: mx + nx * bend * 2, y: my + ny * bend * 2 };
}

export type LoopSide = 'top' | 'right' | 'bottom' | 'left';

/** A self-loop on one side of `r` (an edge whose from and to are the same node); the label sits just outside the loop. */
export function selfLoop(ctx: Ctx, r: Rect, side: LoopSide, o: EdgeOpts = {}, labelsOut?: string[]): string {
  const style = o.style ?? 'primary';
  const dir = o.dir ?? 'fwd';
  const R = 30, half = 11, peak = R * 0.75;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let a: Point, b: Point, c1: Point, c2: Point, lab: Point;
  const po = { mono: o.mono, fill: labelFill(style), step: o.step, badgeFill: style === 'accent' ? 'var(--dk-accent)' : undefined };
  const pb = pillBox(0, 0, o.label, po);
  switch (side) {
    case 'right': a = { x: r.x + r.w, y: cy - half }; b = { x: r.x + r.w, y: cy + half }; c1 = { x: a.x + R, y: a.y - 12 }; c2 = { x: b.x + R, y: b.y + 12 }; lab = { x: r.x + r.w + peak + 5 + pb.w / 2, y: cy }; break;
    case 'left': a = { x: r.x, y: cy + half }; b = { x: r.x, y: cy - half }; c1 = { x: a.x - R, y: a.y + 12 }; c2 = { x: b.x - R, y: b.y - 12 }; lab = { x: r.x - peak - 5 - pb.w / 2, y: cy }; break;
    case 'bottom': a = { x: cx + half, y: r.y + r.h }; b = { x: cx - half, y: r.y + r.h }; c1 = { x: a.x + 12, y: a.y + R }; c2 = { x: b.x - 12, y: b.y + R }; lab = { x: cx, y: r.y + r.h + peak + 4 + pb.h / 2 }; break;
    default: a = { x: cx - half, y: r.y }; b = { x: cx + half, y: r.y }; c1 = { x: a.x - 12, y: a.y - R }; c2 = { x: b.x + 12, y: b.y - R }; lab = { x: cx, y: r.y - peak - 4 - pb.h / 2 };
  }
  const d = `M${fmt(a.x)},${fmt(a.y)} C${fmt(c1.x)},${fmt(c1.y)} ${fmt(c2.x)},${fmt(c2.y)} ${fmt(b.x)},${fmt(b.y)}`;
  let out = edgePath(ctx, d, style, dir, a, b);
  const ext: Rect = { x: Math.min(a.x, b.x, (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8) - 2, y: Math.min(a.y, b.y, (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8) - 2, w: 0, h: 0 };
  ext.w = Math.max(a.x, b.x, (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8) + 2 - ext.x;
  ext.h = Math.max(a.y, b.y, (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8) + 2 - ext.y;
  if (o.extentsOut) o.extentsOut.push(ext);
  if (o.label || o.step !== undefined) {
    lab.x += o.labelOffset?.x ?? 0; lab.y += o.labelOffset?.y ?? 0;
    const label = pill(lab.x, lab.y, o.label, po);
    if (labelsOut) labelsOut.push(label); else out += label;
    if (o.extentsOut) o.extentsOut.push({ x: lab.x - pb.w / 2, y: lab.y - pb.h / 2, w: pb.w, h: pb.h });
  }
  return out;
}

/** The polyline segment containing the point at `frac` of the total length. */
export function segmentAt(pts: Point[], frac: number): { horizontal: boolean; length: number } | undefined {
  if (pts.length < 2) return undefined;
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); lens.push(d); total += d; }
  let target = total * Math.min(1, Math.max(0, frac));
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const a = pts[i], b = pts[i + 1];
      return { horizontal: Math.abs(b.y - a.y) <= Math.abs(b.x - a.x), length: lens[i] };
    }
    target -= lens[i];
  }
  return undefined;
}

/**
 * Port on the border of `r` facing point `p`: when `p` lies within the rectangle's vertical (or horizontal) band the
 * port is placed at `p`'s y (or x) on the facing side, so the first segment is exactly horizontal/vertical.
 */
export function portTowards(r: Rect, p: Point): Point {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const inY = p.y >= r.y + 4 && p.y <= r.y + r.h - 4;
  const inX = p.x >= r.x + 4 && p.x <= r.x + r.w - 4;
  const outsideX = p.x < r.x || p.x > r.x + r.w;
  const outsideY = p.y < r.y || p.y > r.y + r.h;
  if (inY && outsideX) return { x: p.x > cx ? r.x + r.w : r.x, y: p.y };
  if (inX && outsideY) return { x: p.x, y: p.y > cy ? r.y + r.h : r.y };
  return anchorOnRect(r, p);
}

/** A polyline edge with arrowhead markers and an optional pill label (and/or numbered step badge). */
export function edge(ctx: Ctx, pts: Point[], o: EdgeOpts = {}, labelsOut?: string[]): string {
  const style = o.style ?? 'primary';
  const dir = o.dir ?? 'fwd';
  let p = pts.map((q) => ({ ...q }));
  const inset = o.inset ?? 1.5;
  if (inset && p.length >= 2) {
    const last = p[p.length - 1], prev = p[p.length - 2];
    const d = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    if (dir !== 'none') { last.x -= ((last.x - prev.x) / d) * inset; last.y -= ((last.y - prev.y) / d) * inset; }
    if (dir === 'both') {
      const f = p[0], n = p[1];
      const d2 = Math.hypot(n.x - f.x, n.y - f.y) || 1;
      f.x += ((n.x - f.x) / d2) * inset; f.y += ((n.y - f.y) / d2) * inset;
    }
  }
  const d = p.map((q, i) => `${i === 0 ? 'M' : 'L'}${fmt(q.x)},${fmt(q.y)}`).join(' ');
  let out = edgePath(ctx, d, style, dir, p[0], p[p.length - 1]);
  if (o.label || o.step !== undefined) {
    const at = pointAt(pts, o.labelPos ?? 0.5);
    let dx = o.labelOffset?.x ?? 0, dy = o.labelOffset?.y ?? 0;
    const po = { mono: o.mono, fill: labelFill(style), step: o.step, badgeFill: style === 'accent' ? 'var(--dk-accent)' : undefined };
    const box = pillBox(at.x, at.y, o.label, po);
    const seg = segmentAt(pts, o.labelPos ?? 0.5);
    if (!o.labelOffset && seg) {
      // a pill that would swallow its own segment (incl. arrowhead) is moved off the line instead
      if (seg.horizontal && (o.place === 'above' || box.w > seg.length - 16)) dy = -(box.h / 2 + 4);
      else if (!seg.horizontal && box.h > seg.length - 16) dx = box.w / 2 + 6;
    }
    if (seg && !o.labelOffset && o.place !== 'above' && seg.horizontal && box.w > seg.length - 16 && pts.length === 2 && o.label) {
      ctx.issues.push(`edge label "${o.label}" (~${Math.ceil(box.w)}px) is wider than its ${Math.round(seg.length)}px edge and was lifted above the line`);
    }
    const label = pill(at.x + dx, at.y + dy, o.label, po);
    if (labelsOut) labelsOut.push(label); else out += label;
    if (o.extentsOut) o.extentsOut.push({ x: box.x + dx, y: box.y + dy, w: box.w, h: box.h });
  }
  return out;
}

/** Point on the border of `r` along the ray from its centre towards `toward`. */
export function anchorOnRect(r: Rect, toward: Point): Point {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const dx = toward.x - cx, dy = toward.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: r.y };
  const sx = dx === 0 ? Infinity : (r.w / 2) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (r.h / 2) / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

/** A labelled group rectangle (drawn behind its member nodes). */
export function group(r: Rect, label: string, role?: Role, align: 'left' | 'right' = 'left'): string {
  const fill = role ? fillFor(role) : 'var(--dk-fill-box)';
  return `<g class="dk-group">` +
    `<rect x="${fmt(r.x)}" y="${fmt(r.y)}" width="${fmt(r.w)}" height="${fmt(r.h)}" rx="5" fill="${fill}" fill-opacity="${role ? 0.35 : 0.6}" stroke="var(--dk-rule)" stroke-width="1" stroke-dasharray="4 3"/>` +
    textLines(align === 'right' ? r.x + r.w - 8 : r.x + 8, r.y + 11, [label], { size: FONT.tiny, anchor: align === 'right' ? 'end' : 'start', fill: 'var(--dk-slate)', weight: 600, letterSpacing: '0.06em', upper: true }) +
    `</g>`;
}

/** A slate annotation. */
export function note(x: number, y: number, text: string, w = 200): string {
  const lines = wrap(text, w / ITALIC, FONT.small);
  return textLines(x, y, lines, { size: FONT.small, anchor: 'start', fill: 'var(--dk-slate)', italic: true, valign: 'top' });
}

/** Legend row(s); returns markup positioned at (0, y) and its height. */
export function legend(items: LegendItem[], width: number, y: number): { body: string; h: number } {
  const size = FONT.small;
  const gap = 18;
  const rowH = 20;
  let x = 0, row = 0;
  const parts: string[] = [];
  for (const it of items) {
    const tw = measure(it.label, size);
    const itemW = 22 + 6 + tw;
    if (x > 0 && x + itemW > width) { x = 0; row++; }
    const cy = y + row * rowH + rowH / 2;
    if (it.role) {
      parts.push(`<rect x="${fmt(x)}" y="${fmt(cy - 6)}" width="20" height="12" rx="2" fill="${fillFor(it.role)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
    } else if (it.state) {
      const st = it.state;
      const stroke = st === 'muted' ? 'var(--dk-rule)' : st === 'active' ? 'var(--dk-active)' : st === 'current' ? 'var(--dk-accent)' : 'var(--dk-ink)';
      const fill = st === 'built' ? 'var(--dk-fill-backend)' : 'var(--dk-fill-box)';
      const dash = st === 'active' ? ' stroke-dasharray="4 2"' : '';
      parts.push(`<rect x="${fmt(x)}" y="${fmt(cy - 6)}" width="20" height="12" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${st === 'active' ? 1.5 : st === 'current' ? 1.75 : 1}"${dash}/>`);
    } else if (it.box) {
      const stroke = it.box === 'accent' ? 'var(--dk-accent)' : 'var(--dk-ink)';
      const dash = it.box === 'dashed' ? ' stroke-dasharray="4 2"' : '';
      parts.push(`<rect x="${fmt(x)}" y="${fmt(cy - 6)}" width="20" height="12" rx="2" fill="var(--dk-fill-box)" stroke="${stroke}" stroke-width="${it.box === 'accent' ? 1.75 : 1}"${dash}/>`);
    } else if (it.line) {
      const stroke = strokeFor(it.line);
      const dash = it.line === 'dashed' ? ' stroke-dasharray="5 3"' : '';
      parts.push(`<path d="M${fmt(x)},${fmt(cy)} L${fmt(x + 20)},${fmt(cy)}" stroke="${stroke}" stroke-width="${it.line === 'accent' ? 1.5 : 1}"${dash}/>` +
        `<path d="M${fmt(x + 15)},${fmt(cy - 3.5)} L${fmt(x + 20.5)},${fmt(cy)} L${fmt(x + 15)},${fmt(cy + 3.5)} z" fill="${stroke}"/>`);
    }
    parts.push(textLines(x + 26, cy, [it.label], { size, anchor: 'start', fill: 'var(--dk-slate)' }));
    x += itemW + gap;
  }
  return { body: `<g class="dk-legend">${parts.join('')}</g>`, h: (row + 1) * rowH };
}

/** A thin rule-coloured line. */
export function rule(x1: number, y1: number, x2: number, y2: number, dashed = false): string {
  return `<path d="M${fmt(x1)},${fmt(y1)} L${fmt(x2)},${fmt(y2)}" stroke="var(--dk-rule)" stroke-width="1"${dashed ? ' stroke-dasharray="3 3"' : ''}/>`;
}

export function translate(x: number, y: number, inner: string, cls?: string): string {
  return `<g${cls ? ` class="${cls}"` : ''} transform="translate(${fmt(x)},${fmt(y)})">${inner}</g>`;
}
