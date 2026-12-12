import type { TreeNode, TreeSpec } from '../types.js';
import { FONT, fmt, measure } from '../text.js';
import { type Body, type Ctx, node, pill } from '../svg.js';

interface Laid {
  n: TreeNode;
  w: number;
  h: number;
  /** breadth-axis centre */
  b: number;
  depth: number;
  children: Laid[];
  subtree: number;
}

const SIB_GAP = 14;
const LEVEL_GAP = 40;

function nodeSize(n: TreeNode): { w: number; h: number } {
  const w = Math.max(64, measure(n.label, FONT.label, n.mono, !!n.accent) + 22, n.sub ? measure(n.sub, FONT.tiny) + 22 : 0);
  return { w: Math.min(w, 220), h: n.sub ? 40 : 30 };
}

/** `tree`: tidy top-down (or left-right) tree with orthogonal "fork" connectors. */
export function layoutTree(spec: Omit<TreeSpec, 'figure' | 'caption' | 'look'> & { width?: number }, _ctx: Ctx, width: number): Body {
  const right = spec.direction === 'right';

  const build = (n: TreeNode, depth: number): Laid => {
    const { w, h } = nodeSize(n);
    const children = (n.children ?? []).map((c) => build(c, depth + 1));
    const own = right ? h : w;
    const kids = children.reduce((s, c) => s + c.subtree, 0) + Math.max(0, children.length - 1) * SIB_GAP;
    return { n, w, h, b: 0, depth, children, subtree: Math.max(own, kids) };
  };
  const root = build(spec.root, 0);

  const place = (l: Laid, start: number) => {
    l.b = start + l.subtree / 2;
    let cursor = start + (l.subtree - (l.children.reduce((s, c) => s + c.subtree, 0) + Math.max(0, l.children.length - 1) * SIB_GAP)) / 2;
    for (const c of l.children) { place(c, cursor); cursor += c.subtree + SIB_GAP; }
  };
  place(root, 0);

  // depth extents
  const all: Laid[] = [];
  const walk = (l: Laid) => { all.push(l); l.children.forEach(walk); };
  walk(root);
  const depthSize: number[] = [];
  for (const l of all) depthSize[l.depth] = Math.max(depthSize[l.depth] ?? 0, right ? l.w : l.h);
  const depthStart: number[] = [];
  let acc = 0;
  for (let d = 0; d < depthSize.length; d++) { depthStart[d] = acc; acc += depthSize[d] + LEVEL_GAP; }
  const depthTotal = acc - LEVEL_GAP;

  const breadth = root.subtree;
  // centre the tree horizontally when it is narrower than the column
  const offset = !right && breadth < width ? (width - breadth) / 2 : 0;

  const rect = (l: Laid) => {
    if (right) {
      return { x: depthStart[l.depth], y: l.b - l.h / 2, w: l.w, h: l.h };
    }
    return { x: offset + l.b - l.w / 2, y: depthStart[l.depth] + (depthSize[l.depth] - l.h) / 2, w: l.w, h: l.h };
  };

  const parts: string[] = [];
  for (const l of all) {
    const r = rect(l);
    if (l.children.length) {
      const kidsR = l.children.map(rect);
      if (right) {
        const xMid = r.x + r.w + LEVEL_GAP / 2;
        const ys = kidsR.map((k) => k.y + k.h / 2);
        parts.push(`<path d="M${fmt(r.x + r.w)},${fmt(r.y + r.h / 2)} L${fmt(xMid)},${fmt(r.y + r.h / 2)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
        parts.push(`<path d="M${fmt(xMid)},${fmt(Math.min(...ys))} L${fmt(xMid)},${fmt(Math.max(...ys))}" stroke="var(--dk-ink)" stroke-width="1"/>`);
        kidsR.forEach((k, i) => {
          const c = l.children[i];
          const stroke = c.n.accent ? 'var(--dk-accent)' : 'var(--dk-ink)';
          parts.push(`<path d="M${fmt(xMid)},${fmt(k.y + k.h / 2)} L${fmt(k.x)},${fmt(k.y + k.h / 2)}" stroke="${stroke}" stroke-width="${c.n.accent ? 1.5 : 1}"${c.n.dashed ? ' stroke-dasharray="4 3"' : ''}/>`);
          if (c.n.edge) parts.push(pill((xMid + k.x) / 2, k.y + k.h / 2 - 10, c.n.edge, { size: FONT.tiny, fill: 'var(--dk-slate)' }));
        });
      } else {
        const yMid = r.y + r.h + LEVEL_GAP / 2;
        const xs = kidsR.map((k) => k.x + k.w / 2);
        parts.push(`<path d="M${fmt(r.x + r.w / 2)},${fmt(r.y + r.h)} L${fmt(r.x + r.w / 2)},${fmt(yMid)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
        parts.push(`<path d="M${fmt(Math.min(...xs))},${fmt(yMid)} L${fmt(Math.max(...xs))},${fmt(yMid)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
        kidsR.forEach((k, i) => {
          const c = l.children[i];
          const stroke = c.n.accent ? 'var(--dk-accent)' : 'var(--dk-ink)';
          parts.push(`<path d="M${fmt(k.x + k.w / 2)},${fmt(yMid)} L${fmt(k.x + k.w / 2)},${fmt(k.y)}" stroke="${stroke}" stroke-width="${c.n.accent ? 1.5 : 1}"${c.n.dashed ? ' stroke-dasharray="4 3"' : ''}/>`);
          if (c.n.edge) parts.push(pill(k.x + k.w / 2, (yMid + k.y) / 2, c.n.edge, { size: FONT.tiny, fill: 'var(--dk-slate)' }));
        });
      }
    }
  }
  for (const l of all) {
    const r = rect(l);
    parts.push(node({ ...r, ctx: _ctx, label: l.n.label, sub: l.n.sub, role: l.n.role, mono: l.n.mono, accent: l.n.accent, dashed: l.n.dashed }));
  }

  const w = right ? Math.max(width, depthTotal) : Math.max(width, breadth);
  const h = right ? breadth : depthTotal;
  return { body: parts.join(''), w, h };
}
