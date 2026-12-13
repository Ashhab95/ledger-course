import type { StackSpec } from '../types.js';
import { FONT, ITALIC, measure, wrap } from '../text.js';
import { type Body, type Ctx, type Rect, edge, node, rule, textLines } from '../svg.js';

/** `stack`: layers top→bottom, arrows in the gaps (adjacent) or along a left gutter (spanning), side notes on the right. */
export function layoutStack(spec: Omit<StackSpec, 'figure' | 'caption' | 'look'> & { width?: number }, ctx: Ctx, width: number): Body {
  const layers = spec.layers;
  const idx = (ref: string | number): number => {
    if (typeof ref === 'number') return ref;
    const i = layers.findIndex((l) => (l.id ?? l.label) === ref || l.label === ref);
    return i;
  };
  const arrows = (spec.arrows ?? []).map((a) => ({ ...a, fi: idx(a.from), ti: idx(a.to) })).filter((a) => a.fi >= 0 && a.ti >= 0 && a.fi !== a.ti);
  const hasSide = (spec.side ?? []).length > 0;
  const hasLong = arrows.some((a) => Math.abs(a.fi - a.ti) > 1);

  const sideW = hasSide ? Math.min(200, Math.max(140, width * 0.32)) : 0;
  const gutter = hasLong ? 64 : 0;
  const layerX = gutter;
  const layerW = width - sideW - (hasSide ? 18 : 0) - gutter;

  // vertical positions
  const ys: number[] = [];
  const hs: number[] = [];
  let y = 0;
  for (let i = 0; i < layers.length; i++) {
    const h = layers[i].sub ? 44 : 34;
    ys.push(y); hs.push(h);
    const between = arrows.filter((a) => Math.min(a.fi, a.ti) === i && Math.max(a.fi, a.ti) === i + 1);
    const labelled = between.some((a) => a.label || a.step !== undefined);
    const gap = between.length ? (labelled ? 36 : 22) : 12;
    y += h + (i < layers.length - 1 ? gap : 0);
  }
  const totalH = y;

  const parts: string[] = [];
  const labels: string[] = [];
  layers.forEach((l, i) => {
    parts.push(node({ ctx, x: layerX, y: ys[i], w: layerW, h: hs[i], label: l.label, sub: l.sub, role: l.role, mono: l.mono, accent: l.accent, id: l.id ?? l.label }));
  });

  // adjacent arrows: spread horizontally in the gap
  const pairs = new Map<string, typeof arrows>();
  for (const a of arrows) {
    const lo = Math.min(a.fi, a.ti), hi = Math.max(a.fi, a.ti);
    if (hi - lo !== 1) continue;
    const k = `${lo}-${hi}`;
    pairs.set(k, [...(pairs.get(k) ?? []), a]);
  }
  for (const [, group] of pairs) {
    const n = group.length;
    const spread = Math.min(160, (layerW - 40) / Math.max(1, n));
    group.forEach((a, j) => {
      const cx = layerX + layerW / 2 + (j - (n - 1) / 2) * spread;
      const down = a.ti > a.fi;
      const yTop = ys[Math.min(a.fi, a.ti)] + hs[Math.min(a.fi, a.ti)];
      const yBot = ys[Math.max(a.fi, a.ti)];
      const pts = down ? [{ x: cx, y: yTop }, { x: cx, y: yBot }] : [{ x: cx, y: yBot }, { x: cx, y: yTop }];
      parts.push(edge(ctx, pts, { style: a.style, dir: a.dir, label: a.label, mono: a.mono, step: a.step }));
    });
  }

  // spanning arrows: route through the left gutter
  const longs = arrows.filter((a) => Math.abs(a.fi - a.ti) > 1);
  longs.forEach((a, j) => {
    const gx = gutter - 22 - j * 18;
    const y1 = ys[a.fi] + hs[a.fi] / 2;
    const y2 = ys[a.ti] + hs[a.ti] / 2;
    const pts = [{ x: layerX, y: y1 }, { x: gx, y: y1 }, { x: gx, y: y2 }, { x: layerX, y: y2 }];
    parts.push(edge(ctx, pts, { style: a.style ?? 'muted', dir: a.dir, label: a.label, mono: a.mono, step: a.step, labelPos: 0.5 }, labels));
  });
  parts.push(...labels);

  // side notes
  for (const s of spec.side ?? []) {
    const i = idx(s.layer);
    if (i < 0) continue;
    const sx = layerX + layerW + 18;
    const cy = ys[i] + hs[i] / 2;
    parts.push(rule(layerX + layerW + 2, cy, sx - 4, cy));
    const lines = wrap(s.text, (sideW - 6) / ITALIC, FONT.small); // italic: see text.ts
    parts.push(textLines(sx, cy, lines, { size: FONT.small, anchor: 'start', fill: 'var(--dk-slate)', italic: true }));
  }

  void measure;
  const anchors = new Map<string, Rect>();
  layers.forEach((l, i) => {
    const r = { x: layerX, y: ys[i], w: layerW, h: hs[i] };
    anchors.set(String(i), r); anchors.set(l.label, r); if (l.id) anchors.set(l.id, r);
  });
  return { body: parts.join(''), w: width, h: totalH, anchors };
}
