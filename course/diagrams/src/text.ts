/** Text metrics without a DOM: per-character width classes tuned for Inter (sans) and JetBrains Mono. */

/** Rendered text is never smaller than 11px (figures are never scaled below 1.0 in the lesson column). */
export const FONT = {
  label: 13,
  small: 11.5,
  tiny: 11,
  mono: 12.5,
  title: 13,
} as const;

const NARROW = /[iljtfI!|.,;:'"`()\[\]{} ·]/;
const WIDE = /[mwMW@%]/;
const UPPER = /[A-Z]/;
const DIGIT = /[0-9]/;

/**
 * Approximate rendered width (px) of `text` at `size` px.
 * Per-character-class advances calibrated against SF Pro Text in Chromium on macOS (2026-11-09), +3% safety:
 * lower 0.513 · narrow 0.279 · wide 0.821 · upper 0.625 · digit 0.576 · space 0.204 · mono 0.601 em.
 */
export function measure(text: string, size: number, mono = false, bold = false): number {
  if (!text) return 0;
  if (mono) return text.length * size * 0.61;
  if (text.includes('`')) {
    // `code` spans are monospace; the backticks themselves are not drawn
    return text.split('`').reduce((w, part, k) => w + (k % 2 ? part.length * size * 0.61 : measure(part, size, false, bold)), 0);
  }
  const weight = bold ? 1.05 : 1; // SF Pro semibold runs ≈5% wider
  let em = 0;
  for (const ch of text) {
    if (ch === ' ') em += 0.22;
    else if (NARROW.test(ch)) em += 0.29;
    else if (WIDE.test(ch)) em += 0.85;
    else if (UPPER.test(ch)) em += 0.645;
    else if (DIGIT.test(ch)) em += 0.595;
    else if (/[→←↔↑↓]/.test(ch)) em += 0.93;
    else em += 0.53;
  }
  return em * size * weight;
}

/** Greedy word wrap; honours explicit "\n". Never returns an empty array. */
export function wrap(text: string, maxWidth: number, size: number, mono = false): string[] {
  const out: string[] = [];
  for (const para of String(text ?? '').split(/\\n|\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) { out.push(''); continue; }
    let line = '';
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (line && measure(candidate, size, mono) > maxWidth) {
        out.push(line);
        line = w;
      } else {
        line = candidate;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}
