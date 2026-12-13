/** Text metrics without a DOM: measured per-character advances for the system UI font, fixed-pitch arithmetic for monospace. */

/** Rendered text is never smaller than 11px (figures are never scaled below 1.0 in the lesson column). */
export const FONT = {
  label: 13,
  small: 11.5,
  tiny: 11,
  mono: 12.5,
  title: 13,
} as const;

// Per-character advances (1/1000 em) of the system UI font (SF Pro Text) in Chromium on macOS, measured at 12px with
// canvas.measureText on 2026-12-12 for regular (400–500) and semibold (600). Summing them reproduces real label widths
// to within 1%; the earlier per-class approximation underestimated labels with digits, "+" and spaces by up to 6%.
const CHARS = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~→←↔↑↓·…×≥≤—–’“”✓≠∞é";
const SANS_W = [281, 311, 478, 630, 630, 925, 711, 297, 382, 382, 472, 629, 297, 471, 297, 305, 629, 464, 604, 627, 643, 618, 636, 588, 639, 636, 297, 297, 629, 628, 629, 513, 918, 674, 657, 716, 726, 596, 572, 746, 742, 268, 538, 659, 568, 874, 742, 771, 635, 771, 653, 637, 631, 737, 673, 967, 679, 654, 662, 382, 305, 382, 630, 545, 500, 552, 614, 559, 614, 570, 362, 609, 588, 247, 247, 543, 253, 870, 583, 590, 610, 609, 390, 513, 363, 583, 542, 774, 524, 543, 539, 382, 259, 382, 630, 906, 906, 958, 781, 781, 296, 805, 630, 628, 628, 874, 583, 296, 458, 458, 866, 628, 904, 571];
const BOLD_W = [266, 341, 539, 658, 658, 999, 733, 331, 413, 413, 480, 657, 331, 479, 331, 325, 666, 496, 630, 655, 672, 648, 668, 611, 675, 668, 331, 331, 657, 656, 657, 542, 924, 713, 681, 733, 740, 613, 589, 756, 770, 301, 580, 692, 586, 896, 759, 781, 661, 781, 681, 663, 649, 752, 705, 995, 712, 688, 671, 413, 325, 413, 658, 575, 500, 577, 638, 577, 638, 590, 396, 633, 618, 274, 273, 582, 281, 912, 613, 608, 634, 634, 423, 542, 399, 613, 569, 823, 562, 579, 557, 413, 286, 413, 658, 931, 931, 972, 804, 804, 330, 904, 657, 656, 656, 896, 613, 330, 522, 522, 896, 656, 912, 590];
const SANS = new Map<string, number>([...CHARS].map((c, i) => [c, SANS_W[i]]));
const BOLD = new Map<string, number>([...CHARS].map((c, i) => [c, BOLD_W[i]]));
/** Safety margin on top of the measured advances (kerning, other weights, sub-pixel rounding). */
const SAFETY = 1.025;

/**
 * Rendered width (px) of `text` at `size` px. Monospace is 0.602 em per character (SF Mono / Menlo); sans text is the
 * sum of measured advances; characters outside the table count as 0.62 em (wide enough for most symbols, CJK excluded).
 */
export function measure(text: string, size: number, mono = false, bold = false): number {
  if (!text) return 0;
  if (mono) return text.length * size * 0.61;
  if (text.includes('`')) {
    // `code` spans are monospace; the backticks themselves are not drawn
    return text.split('`').reduce((w, part, k) => w + (k % 2 ? part.length * size * 0.61 : measure(part, size, false, bold)), 0);
  }
  const table = bold ? BOLD : SANS;
  let em = 0;
  for (const ch of text) em += table.get(ch) ?? 620;
  return (em / 1000) * size * SAFETY;
}

/** Italic text (notes, side notes) runs a little wider than upright text: wrap it against a correspondingly narrower width. */
export const ITALIC = 1.05;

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
