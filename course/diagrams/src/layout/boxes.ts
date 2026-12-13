import type { BoxesSpec, Point } from '../types.js';
import { type Body, type Ctx, type Rect, curveControl, curvedEdge, edge, group, node, note, portTowards, selfLoop, translate } from '../svg.js';
import { FONT, ITALIC, wrap } from '../text.js';

/** `boxes`: explicit x/y nodes, labelled edges (straight, routed via waypoints, curved, or self-loops), groups behind, notes. Deterministic — nothing is auto-placed. */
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
    extents.push({ x, y, w: x2 - x, h: y2 - y });
  }

  for (const e of spec.edges ?? []) {
    const a = rects.get(e.from), b = rects.get(e.to);
    if (!a || !b) continue;
    const common = { style: e.style, dir: e.dir, label: e.label, mono: e.mono, labelPos: e.labelPos, labelOffset: e.labelOffset, step: e.step, extentsOut: extents };
    if (e.from === e.to) {
      parts.push(selfLoop(ctx, a, e.loop ?? 'top', common, labels));
      continue;
    }
    const via = e.via ?? [];
    const ca: Point = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const cb: Point = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    if (!via.length && e.curve) {
      const c = curveControl(ca, cb, e.curve);
      const start = portTowards(a, c), end = portTowards(b, c);
      parts.push(curvedEdge(ctx, start, end, e.curve, common, labels));
      extents.push({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) });
      continue;
    }
    const start = portTowards(a, via[0] ?? cb);
    const end = portTowards(b, via[via.length - 1] ?? ca);
    const pts = [start, ...via, end];
    parts.push(edge(ctx, pts, common, labels));
    for (const p of pts) { maxX = Math.max(maxX, p.x + 6); maxY = Math.max(maxY, p.y + 6); }
  }

  for (const n of spec.nodes) {
    parts.push(node({ ...n, id: n.id, ctx }));
    maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h);
  }

  // edge labels last so a pill is never hidden behind a box
  parts.push(...labels);

  for (const nt of spec.notes ?? []) {
    const nw = nt.w ?? Math.max(120, width - nt.x - 8);
    parts.push(note(nt.x, nt.y, nt.text, nw));
    maxY = Math.max(maxY, nt.y + wrap(nt.text, nw / ITALIC, FONT.small).length * FONT.small * 1.3 + 6);
  }

  // anything that pokes out above/left of the origin (a lifted pill, a loop, a curve's peak, a group border) shifts the
  // whole drawing instead of being clipped by the viewBox
  let minX = 0, minY = 0;
  for (const r of extents) {
    maxX = Math.max(maxX, r.x + r.w + 2); maxY = Math.max(maxY, r.y + r.h + 2);
    minX = Math.min(minX, r.x - 2); minY = Math.min(minY, r.y - 2);
  }
  let body = parts.join('');
  let anchors = rects;
  if (minX < 0 || minY < 0) {
    body = translate(-minX, -minY, body);
    anchors = new Map([...rects].map(([k, r]) => [k, { ...r, x: r.x - minX, y: r.y - minY }]));
    maxX -= minX; maxY -= minY;
  }
  return { body, w: Math.max(width, maxX), h: Math.max(spec.height ? spec.height - minY : 0, maxY + 4), anchors }; // an explicit height never clips notes or labels below it
}
