/**
 * Diagram kit public API.
 *   renderDiagram(spec, opts?) → HTML string: <figure class="dk-figure"><svg …/><figcaption/><p class="dk-look"/></figure>
 *   validateDiagram(spec)    → { ok, errors }
 * Colours come from CSS variables declared in ../palette.css (dark default, html[data-theme="light"] switches).
 */
import type { DiagramSpec, RenderOptions, ValidationResult } from './types.js';
import { esc, fmt } from './text.js';
import { SANS, defs, legend as legendRow, newCtx, translate } from './svg.js';
import { COMPACT_WIDTH, DEFAULT_WIDTH, layoutAny } from './layout/index.js';
import { DiagramError, assertSpec, validateDiagram } from './validate.js';
import { type MapSpec, expandMap, isMapSpec } from './map.js';

export * from './types.js';
export { validateDiagram, DiagramError };
export { measure, wrap } from './text.js';
export * from './map.js';

const MARGIN = 8;

/** Render a validated spec to an SVG string plus caption markup. Throws DiagramError when the spec is invalid. */
export function renderDiagram(input: DiagramSpec | MapSpec, opts: RenderOptions = {}): string {
  assertSpec(input);
  // a map figure is drawn as the boxes figure it stands for (see map.ts)
  const spec: DiagramSpec = isMapSpec(input) ? expandMap(input) : input;
  if (isMapSpec(input)) opts = { ...opts, className: [opts.className, 'dk-figure--map', `dk-figure--map-${input.view}`].filter(Boolean).join(' ') };
  const compact = spec.size === 'compact';
  const width = spec.width ?? (compact ? COMPACT_WIDTH : DEFAULT_WIDTH);
  const ctx = newCtx(opts.idPrefix ?? `dk-${spec.figure}`);
  const body = layoutAny(spec, ctx, width);
  const innerW = Math.max(width, body.w);
  let h = body.h;
  const parts: string[] = [translate(MARGIN, MARGIN, body.body, 'dk-body')];
  if (spec.legend?.length) {
    const lg = legendRow(spec.legend, innerW, 0);
    parts.push(translate(MARGIN, MARGIN + h + 14, lg.body));
    h += 14 + lg.h;
  }
  const W = innerW + MARGIN * 2;
  const H = h + MARGIN * 2;
  const titleId = `${ctx.id}-title`;
  const svg =
    `<svg class="dk-svg dk-svg--${spec.type}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(W)} ${fmt(H)}" width="${fmt(W)}" height="${fmt(H)}" data-width="${fmt(W)}" style="--dk-w:${fmt(W)}" role="img" aria-labelledby="${titleId}">` +
    `<title id="${titleId}">Figure ${esc(spec.figure)} — ${esc(spec.caption.replace(/`/g, ''))}</title>` +
    defs(ctx) +
    `<g font-family="${SANS}" font-size="12.5">${parts.join('')}</g>` +
    `</svg>`;
  if (opts.bare) return svg;

  const caption = opts.caption === false ? '' :
    `<figcaption class="dk-caption"><span class="dk-figno">Figure ${esc(spec.figure)}</span><span class="dk-dash"> — </span>${inlineCode(spec.caption)}</figcaption>` +
    `<p class="dk-look">${lookHtml(spec.look)}</p>`;
  const cls = ['dk-figure', `dk-figure--${spec.type}`, compact ? 'dk-figure--compact' : '', opts.className ?? ''].filter(Boolean).join(' ');
  // the svg has its natural size as width/height; the page CSS lets it scale DOWN to the reading column (never up)
  return `<figure class="${cls}" data-figure="${esc(spec.figure)}"><div class="dk-scroll">${svg}</div>${caption}</figure>`;
}

/** Bold the leading "Look at" of the look paragraph. */
export function lookHtml(look: string): string {
  const m = /^(\s*)(look at)\b([\s\S]*)$/i.exec(look);
  if (!m) return inlineCode(look);
  return `<strong>${esc(m[2])}</strong>${inlineCode(m[3])}`;
}

/** Escape text and turn `backtick` spans into <code>. */
export function inlineCode(text: string): string {
  return esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** Render, but never throw: invalid specs become a visible error box. */
export function renderDiagramSafe(spec: unknown, opts: RenderOptions = {}): { html: string; result: ValidationResult } {
  const result = validateDiagram(spec);
  if (!result.ok) return { html: errorBox(result.errors), result };
  try {
    return { html: renderDiagram(spec as DiagramSpec | MapSpec, opts), result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { html: errorBox([msg]), result: { ok: false, errors: [msg] } };
  }
}

export function errorBox(errors: string[]): string {
  return `<div class="dk-error" role="alert"><strong>Diagram error</strong><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
}
