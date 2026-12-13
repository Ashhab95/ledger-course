import type { SequenceSpec } from '../types.js';
import { FONT, ITALIC, fmt, wrap } from '../text.js';
import { type Body, type Ctx, type Rect, edge, fillFor, node, pill, pillBox, textLines } from '../svg.js';

const ROW = 36;
const SELF_W = 26;
const SELF_H = 16;
const ACT_W = 8;

/**
 * `sequence`: one lifeline per actor, messages top→bottom in time order. Labels sit on pills on their arrow; a label
 * wider than its arrow is lifted above the line and clamped inside the figure. Self-calls are small loops beside the
 * lifeline; activation bars and notes are optional.
 */
export function layoutSequence(spec: Omit<SequenceSpec, 'figure' | 'caption' | 'look'> & { width?: number }, ctx: Ctx, width: number): Body {
  const actors = spec.actors;
  const n = actors.length;
  const colW = width / n;
  const xs = new Map<string, number>();
  actors.forEach((a, i) => xs.set(a.id, colW * (i + 0.5)));
  const boxW = Math.min(colW - 10, 150);
  // actor boxes share one height: tall enough for the most-wrapped label + sub text (six actors leave ~76px per box)
  const boxH = Math.max(32, ...actors.map((a) => {
    const labelLines = Math.min(2, wrap(a.label, boxW - 10, FONT.label, a.mono).length);
    const subLines = a.sub ? wrap(a.sub, boxW - 8, FONT.tiny).length : 0;
    return Math.ceil(labelLines * FONT.label * 1.3 + (subLines ? subLines * FONT.tiny * 1.3 + 2 : 0) + 12);
  }));
  const acts = spec.activations ?? [];
  const active = (actor: string, k: number) => acts.some((a) => a.actor === actor && k >= a.from && k <= a.to);

  const lines: string[] = [];
  const labels: string[] = [];
  const noteParts: string[] = [];
  const msgY: number[] = [];
  let y = boxH + 14;

  const placeNotes = (after: number) => {
    for (const nt of spec.notes ?? []) {
      if ((nt.after ?? -1) !== after) continue;
      const ids = Array.isArray(nt.over) ? nt.over : [nt.over];
      const cx = ids.map((id) => xs.get(id) ?? 0);
      let x1: number, x2: number;
      if (ids.length > 1) { x1 = Math.min(...cx) - 16; x2 = Math.max(...cx) + 16; }
      else { const w = Math.min(width, Math.max(110, Math.min(200, colW * 1.7))); x1 = cx[0] - w / 2; x2 = cx[0] + w / 2; }
      if (x1 < 0) { x2 -= x1; x1 = 0; }
      if (x2 > width) { x1 = Math.max(0, x1 - (x2 - width)); x2 = width; }
      const tl = wrap(nt.text, (x2 - x1 - 14) / ITALIC, FONT.small);
      const h = tl.length * FONT.small * 1.3 + 10;
      y += 4;
      noteParts.push(`<g class="dk-seq-note"><rect x="${fmt(x1)}" y="${fmt(y)}" width="${fmt(x2 - x1)}" height="${fmt(h)}" rx="3" fill="var(--dk-fill-box)" stroke="var(--dk-rule)" stroke-width="1"/>` +
        textLines((x1 + x2) / 2, y + h / 2, tl, { size: FONT.small, fill: 'var(--dk-slate)', italic: true }) + `</g>`);
      y += h + 8;
    }
  };

  placeNotes(-1);
  spec.messages.forEach((m, k) => {
    const xa = xs.get(m.from), xb = xs.get(m.to);
    if (xa === undefined || xb === undefined) { msgY.push(y); return; }
    const style = m.style ?? 'primary';
    const po = { pad: 3, mono: m.mono, step: m.step, fill: style === 'accent' ? 'var(--dk-accent)' : style === 'primary' ? 'var(--dk-ink)' : 'var(--dk-slate)', badgeFill: style === 'accent' ? 'var(--dk-accent)' : undefined };
    const has = !!m.label || m.step !== undefined;
    const box = has ? pillBox(0, 0, m.label, po) : undefined;
    if (m.from === m.to) {
      // self-call: a loop on the right of the lifeline (on the left when there is no room)
      const off = active(m.from, k) ? ACT_W / 2 : 0;
      const roomRight = width - (xa + off + SELF_W + 6);
      const right = !box || box.w <= roomRight || xa - off - SELF_W - 6 < box.w;
      const s = right ? 1 : -1;
      const lift = box && box.w > (right ? roomRight : xa - off - SELF_W - 6);
      y += 20 + (lift ? box!.h : 0);
      msgY.push(y);
      const x0 = xa + s * off, x1 = xa + s * (off + SELF_W);
      lines.push(edge(ctx, [{ x: x0, y }, { x: x1, y }, { x: x1, y: y + SELF_H }, { x: x0, y: y + SELF_H }], { style, dir: m.dir }));
      if (box) {
        let cx = x1 + s * (6 + box.w / 2), cy = y + SELF_H / 2;
        if (lift) { cx = xa + s * SELF_W / 2; cy = y - box.h / 2 - 4; }
        cx = Math.min(width - box.w / 2 - 1, Math.max(box.w / 2 + 1, cx));
        labels.push(pill(cx, cy, m.label, po));
      }
      y += SELF_H + 10;
    } else {
      const dirSign = xb > xa ? 1 : -1;
      const x0 = xa + (active(m.from, k) ? dirSign * ACT_W / 2 : 0);
      const x1 = xb - (active(m.to, k) ? dirSign * ACT_W / 2 : 0);
      const span = Math.abs(x1 - x0);
      const lift = !!box && box.w > span - 20;
      y += lift ? box!.h + 16 : 20;
      msgY.push(y);
      lines.push(edge(ctx, [{ x: x0, y }, { x: x1, y }], { style, dir: m.dir }));
      if (box) {
        if (box.w > width - 2) ctx.issues.push(`sequence message label "${m.label}" (~${Math.ceil(box.w)}px) is wider than the ${width}px figure — shorten it`);
        const cx = Math.min(width - box.w / 2 - 1, Math.max(box.w / 2 + 1, (x0 + x1) / 2));
        labels.push(pill(cx, lift ? y - box.h / 2 - 5 : y, m.label, po));
      }
      y += ROW - 20;
    }
    placeNotes(k);
  });
  const bottom = y + 4;

  const parts: string[] = [];
  const anchors = new Map<string, Rect>();
  for (const a of actors) {
    const x = xs.get(a.id)!;
    parts.push(`<path class="dk-lifeline" d="M${fmt(x)},${fmt(boxH)} L${fmt(x)},${fmt(bottom)}" stroke="var(--dk-slate)" stroke-width="1" stroke-dasharray="2 4"/>`);
  }
  for (const act of acts) {
    const x = xs.get(act.actor);
    const y1 = msgY[act.from], y2 = msgY[act.to];
    if (x === undefined || y1 === undefined || y2 === undefined) continue;
    const fill = fillFor(actors.find((a) => a.id === act.actor)?.role);
    parts.push(`<rect class="dk-activation" x="${fmt(x - ACT_W / 2)}" y="${fmt(y1 - 5)}" width="${ACT_W}" height="${fmt(Math.max(10, y2 - y1 + 10 + (act.from === act.to ? SELF_H : 0)))}" fill="${fill}" stroke="var(--dk-ink)" stroke-width="1"/>`);
  }
  parts.push(...noteParts, ...lines);
  for (const a of actors) {
    const x = xs.get(a.id)!;
    const r = { x: x - boxW / 2, y: 0, w: boxW, h: boxH };
    anchors.set(a.id, r);
    parts.push(node({ ...r, ctx, id: a.id, label: a.label, sub: a.sub, role: a.role, mono: a.mono, accent: a.accent, maxW: colW - 2 }));
  }
  parts.push(...labels);
  return { body: parts.join(''), w: width, h: bottom, anchors };
}
