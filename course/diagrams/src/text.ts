/** Text metrics without a DOM: per-character width classes tuned for Inter (sans) and JetBrains Mono. */

export const FONT = {
  label: 12.5,
  small: 11,
  tiny: 10.5,
  mono: 12,
  title: 12.5,
} as const;

const NARROW = /[iljtfI!|.,;:'"`()\[\]{} ]/;
const WIDE = /[mwMW@%]/;
const UPPER = /[A-Z]/;
const DIGIT = /[0-9]/;

/** Approximate rendered width (px) of `text` at `size` px. */
export function measure(text: string, size: number, mono = false): number {
  if (!text) return 0;
  if (mono) return text.length * size * 0.6;
  let em = 0;
  for (const ch of text) {
    if (ch === ' ') em += 0.28;
    else if (NARROW.test(ch)) em += 0.3;
    else if (WIDE.test(ch)) em += 0.86;
    else if (UPPER.test(ch)) em += 0.66;
    else if (DIGIT.test(ch)) em += 0.58;
    else if (/[→←↔↑↓]/.test(ch)) em += 0.9;
    else em += 0.55;
  }
  return em * size;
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
