import type { TimelineSpec } from '../types.js';
import { FONT, fmt, measure } from '../text.js';
import { type Body, type Ctx, fillFor, textLines } from '../svg.js';

/** `timeline`: Gantt-style rows of role-coloured segments on a shared time axis, with ticks and vertical markers. */
export function layoutTimeline(spec: Omit<TimelineSpec, 'figure' | 'caption' | 'look'> & { width?: number }, _ctx: Ctx, width: number): Body {
  const rows = spec.rows;
  const ticks = (spec.ticks ?? []).map((t) => (typeof t === 'number' ? { t, label: String(t) } : { t: t.t, label: t.label ?? String(t.t) }));
  const markers = spec.markers ?? [];
  const labelW = Math.max(70, ...rows.map((r) => measure(r.label, FONT.label, r.mono) + 18));
  const ts = [...rows.flatMap((r) => r.segments.flatMap((s) => [s.from, s.to])), ...ticks.map((t) => t.t), ...markers.map((m) => m.t)];
  const tMin = Math.min(...ts), tMax = Math.max(...ts);
  const span = tMax - tMin || 1;
  const x0 = labelW, x1 = width - 10;
  const sx = (t: number) => x0 + ((t - tMin) / span) * (x1 - x0);

  const rowH = 28, gap = 8;
  const top = markers.length ? 22 : 4;
  const parts: string[] = [];

  rows.forEach((r, i) => {
    const y = top + i * (rowH + gap);
    parts.push(textLines(x0 - 10, y + rowH / 2, [r.label], { size: FONT.label, anchor: 'end', mono: r.mono, fill: 'var(--dk-ink)' }));
    // faint row baseline
    parts.push(`<path d="M${fmt(x0)},${fmt(y + rowH / 2)} L${fmt(x1)},${fmt(y + rowH / 2)}" stroke="var(--dk-rule)" stroke-width="1" stroke-dasharray="2 4"/>`);
    for (const s of r.segments) {
      const xa = sx(s.from), xb = sx(s.to);
      const w = Math.max(2, xb - xa);
      const stroke = s.accent ? 'var(--dk-accent)' : 'var(--dk-ink)';
      parts.push(`<rect class="dk-seg${s.accent ? ' dk-seg--accent' : ''}" x="${fmt(xa)}" y="${fmt(y)}" width="${fmt(w)}" height="${rowH}" rx="2" fill="${fillFor(s.role)}" stroke="${stroke}" stroke-width="${s.accent ? 1.75 : 1}"/>`);
      if (s.label) {
        const size = FONT.small;
        const tw = measure(s.label, size, s.mono);
        if (tw + 8 <= w) {
          parts.push(textLines(xa + w / 2, y + rowH / 2, [s.label], { size, mono: s.mono, fill: 'var(--dk-ink)', weight: s.accent ? 600 : 500 }));
        } else if (xb + 5 + tw <= x1) {
          parts.push(textLines(xb + 5, y + rowH / 2, [s.label], { size, mono: s.mono, anchor: 'start', fill: 'var(--dk-slate)' }));
        } else {
          parts.push(textLines(xa - 5, y + rowH / 2, [s.label], { size, mono: s.mono, anchor: 'end', fill: 'var(--dk-slate)' }));
        }
      }
    }
  });

  const rowsBottom = top + rows.length * (rowH + gap) - gap;
  const axisY = rowsBottom + 8;
  parts.push(`<path d="M${fmt(x0)},${fmt(axisY)} L${fmt(x1)},${fmt(axisY)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
  parts.push(`<path d="M${fmt(x1 - 5)},${fmt(axisY - 3.5)} L${fmt(x1 + 0.5)},${fmt(axisY)} L${fmt(x1 - 5)},${fmt(axisY + 3.5)} z" fill="var(--dk-ink)"/>`);
  for (const t of ticks) {
    const x = sx(t.t);
    parts.push(`<path d="M${fmt(x)},${fmt(axisY)} L${fmt(x)},${fmt(axisY + 5)}" stroke="var(--dk-ink)" stroke-width="1"/>`);
    const tw = measure(t.label, FONT.tiny) / 2 + 1;
    parts.push(textLines(Math.min(width - tw, Math.max(tw, x)), axisY + 14, [t.label], { size: FONT.tiny, fill: 'var(--dk-slate)' }));
  }
  let h = axisY + (ticks.length ? 24 : 8);
  if (spec.axis) {
    parts.push(textLines(x1, h + 2, [spec.axis], { size: FONT.tiny, anchor: 'end', fill: 'var(--dk-slate)', italic: true }));
    h += 16;
  }

  markers.forEach((m) => {
    const x = sx(m.t);
    const color = m.accent ? 'var(--dk-accent)' : 'var(--dk-slate)';
    parts.push(`<path d="M${fmt(x)},${fmt(top - 4)} L${fmt(x)},${fmt(axisY)}" stroke="${color}" stroke-width="${m.accent ? 1.5 : 1}" stroke-dasharray="4 3"/>`);
    // keep the marker label inside the drawing even when the marker sits at either end of the axis
    const mw = measure(m.label, FONT.small, false, !!m.accent) / 2 + 2;
    parts.push(textLines(Math.min(width - mw, Math.max(mw, x)), 8, [m.label], { size: FONT.small, fill: color, weight: m.accent ? 600 : 500 }));
  });

  return { body: parts.join(''), w: width, h };
}
