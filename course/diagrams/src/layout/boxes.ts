import type { BoxesSpec, Point } from '../types.js';
import { type Body, type Ctx, type Rect, edge, group, node, note, portTowards } from '../svg.js';
import { FONT, wrap } from '../text.js';

/** `boxes`: explicit x/y nodes, labelled edges, groups behind, notes. Deterministic — nothing is auto-placed. */
export function layoutBoxes(spec: Omit<BoxesSpec, 'figure' | 'caption' | 'look'> & { width?: number }, ctx: Ctx, width: number): Body {
  const rects = new Map<string, Rect>();
  for (const n of spec.nodes) rects.set(n.id, { x: n.x, y: n.y, w: n.w, h: n.h });

  const parts: string[] = [];
  const labels: string[] = [];
  const extents: Rect[] = [];
  let maxX = 0, maxY = 0;

  for (const g of spec.groups ?? []) {
    const members = g.nodes.map((id) => rects.get(id)).filter((r): r is Rect => !!r);
    if (!members.length) continue;
    const pad = 10, top = 20;
    const x = Math.min(...members.map((r) => r.x)) - pad;
    const y = Math.min(...members.map((r) => r.y)) - top;
    const x2 = Math.max(...members.map((r) => r.x + r.w)) + pad;
    const y2 = Math.max(...members.map((r) => r.y + r.h)) + pad;
    parts.push(group({ x, y, w: x2 - x, h: y2 - y }, g.label, g.role));
    maxX = Math.max(maxX, x2); maxY = Math.max(maxY, y2);
  }

  for (const e of spec.edges ?? []) {
    const a = rects.get(e.from), b = rects.get(e.to);
    if (!a || !b) continue;
    const via = e.via ?? [];
    const ca: Point = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const cb: Point = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const start = portTowards(a, via[0] ?? cb);
    const end = portTowards(b, via[via.length - 1] ?? ca);
    const pts = [start, ...via, end];
    parts.push(edge(ctx, pts, { style: e.style, dir: e.dir, label: e.label, mono: e.mono, labelPos: e.labelPos, labelOffset: e.labelOffset, extentsOut: extents }, labels));
    for (const p of pts) { maxX = Math.max(maxX, p.x + 6); maxY = Math.max(maxY, p.y + 6); }
  }
  for (const r of extents) { maxX = Math.max(maxX, r.x + r.w + 2); maxY = Math.max(maxY, r.y + r.h + 2); }

  for (const n of spec.nodes) {
    parts.push(node({ ...n, id: n.id, ctx }));
    maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h);
  }

  // edge labels last so a pill is never hidden behind a box
  parts.push(...labels);

  for (const nt of spec.notes ?? []) {
    const nw = nt.w ?? Math.max(120, width - nt.x - 8);
    parts.push(note(nt.x, nt.y, nt.text, nw));
    maxY = Math.max(maxY, nt.y + wrap(nt.text, nw, FONT.small).length * FONT.small * 1.3 + 6);
  }

  return { body: parts.join(''), w: Math.max(width, maxX), h: spec.height ?? maxY + 4 };
}
