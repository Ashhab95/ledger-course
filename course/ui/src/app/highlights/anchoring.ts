/**
 * Highlight anchoring — pure functions, no DOM, so the same code runs in the browser and in the unit tests
 * (course/server/src/anchoring.spec.ts).
 *
 * A lesson is seen as an ordered list of text BLOCKS (one per paragraph, list item, table cell, heading …). A highlight
 * lives inside one block and is stored as a text quote plus up to 32 characters of context on each side and the block's
 * position. When the lesson text changes, `locate()` finds the quote again: first where it was, then anywhere in the
 * same block, then in any block, preferring the occurrence whose surroundings match the stored context and that is
 * closest to the old position. A quote that no longer exists is an ORPHAN: it is reported, never dropped.
 */
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';
export const HIGHLIGHT_COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink'];
export const CONTEXT = 32;

export interface Anchor {
  /** The highlighted text exactly as it appeared. */
  quote: string;
  /** Up to CONTEXT characters before / after the quote inside its block. */
  prefix: string;
  suffix: string;
  /** Index of the block in the lesson's block list when the highlight was made, and the quote's offset inside it. */
  block: number;
  start: number;
}

export interface Highlight extends Anchor {
  id: string;
  color: HighlightColor;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Located { block: number; start: number; end: number; exact: boolean }

/** Build the anchor for the characters [start, end) of block `block`. */
export function makeAnchor(blocks: string[], block: number, start: number, end: number): Anchor {
  const text = blocks[block] ?? '';
  return { quote: text.slice(start, end), prefix: text.slice(Math.max(0, start - CONTEXT), start), suffix: text.slice(end, end + CONTEXT), block, start };
}

function commonSuffixLen(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; }
function commonPrefixLen(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; }

function occurrences(text: string, quote: string): number[] {
  const out: number[] = [];
  for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) out.push(i);
  return out;
}

/** Find where an anchor sits in the current block texts, or undefined when its quote is gone (an orphan). */
export function locate(blocks: string[], a: Anchor): Located | undefined {
  if (!a.quote) return undefined;
  const here = blocks[a.block];
  if (here !== undefined && here.startsWith(a.quote, a.start) && here.slice(Math.max(0, a.start - CONTEXT), a.start) === a.prefix) {
    return { block: a.block, start: a.start, end: a.start + a.quote.length, exact: true };
  }
  let best: { block: number; start: number; score: number } | undefined;
  for (let b = 0; b < blocks.length; b++) {
    const text = blocks[b];
    for (const at of occurrences(text, a.quote)) {
      const context = commonSuffixLen(text.slice(0, at), a.prefix) + commonPrefixLen(text.slice(at + a.quote.length), a.suffix);
      // context match dominates; then the same block; then the nearest block; then the nearest offset
      const score = context * 1000 - Math.abs(b - a.block) * 10 - (b === a.block ? Math.min(9, Math.abs(at - a.start) / 50) : 9);
      if (!best || score > best.score) best = { block: b, start: at, score };
    }
  }
  return best ? { block: best.block, start: best.start, end: best.start + a.quote.length, exact: false } : undefined;
}

export interface Resolved { highlight: Highlight; at?: Located }

/** Locate every highlight; orphans come back with `at` undefined. */
export function resolveAll(blocks: string[], highlights: Highlight[]): Resolved[] {
  return highlights.map((h) => ({ highlight: h, at: locate(blocks, h) }));
}

/** After a successful non-exact match, refresh the stored anchor so the next load is exact again. */
export function reanchor(blocks: string[], h: Highlight, at: Located): Highlight {
  return { ...h, ...makeAnchor(blocks, at.block, at.start, at.end) };
}

/** Markdown export: one bullet per highlight in reading order, notes indented below, orphans in their own list. */
export function exportMarkdown(title: string, resolved: Resolved[]): string {
  const found = resolved.filter((r) => r.at).sort((x, y) => x.at!.block - y.at!.block || x.at!.start - y.at!.start);
  const orphans = resolved.filter((r) => !r.at);
  const item = (r: Resolved) => `- ==${r.highlight.quote.replace(/\s+/g, ' ').trim()}== *(${r.highlight.color})*${r.highlight.note ? `\n  - Note: ${r.highlight.note.replace(/\n+/g, ' ')}` : ''}`;
  const lines = [`# Highlights & notes — ${title}`, ''];
  lines.push(...(found.length ? found.map(item) : ['_No highlights yet._']));
  if (orphans.length) lines.push('', '## Not found in the current text', '', ...orphans.map(item));
  return lines.join('\n') + '\n';
}
