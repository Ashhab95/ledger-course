/** DOM side of highlighting: which elements are text blocks, selection → block offsets, and wrapping ranges in <mark>. */
import type { HighlightColor, Located } from './anchoring';

/** Elements whose text is one anchoring block. Figures and code blocks are excluded (v1). */
const BLOCK = 'p, li, td, th, h2, h3, h4, dt, dd, summary, .dk-caption, .dk-look';
const EXCLUDED = 'pre, .code-block, svg, .dk-error';

/** The lesson's text blocks in document order (leaf-most: a list item that holds paragraphs yields the paragraphs). */
export function blocksOf(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(BLOCK)].filter((el) => !el.closest(EXCLUDED) && !el.querySelector(BLOCK));
}

function offsetIn(block: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(block);
  try { r.setEnd(node, offset); } catch { return 0; }
  return r.toString().length;
}

export interface Segment { block: number; start: number; end: number }

/** Split a selection into one segment per text block it touches (whitespace-only pieces are dropped, ends are trimmed). */
export function segmentsOf(blocks: HTMLElement[], range: Range): Segment[] {
  const out: Segment[] = [];
  blocks.forEach((el, i) => {
    if (!range.intersectsNode(el)) return;
    const text = el.textContent ?? '';
    let start = el.contains(range.startContainer) ? offsetIn(el, range.startContainer, range.startOffset) : 0;
    let end = el.contains(range.endContainer) ? offsetIn(el, range.endContainer, range.endOffset) : text.length;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end > start) out.push({ block: i, start, end });
  });
  return out;
}

/** Wrap the characters [start, end) of a block in <mark> elements (one per text node the range crosses). */
export function mark(block: HTMLElement, at: Located, id: string, color: HighlightColor, hasNote: boolean): void {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Text; from: number }> = [];
  let pos = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) { nodes.push({ node: n as Text, from: pos }); pos += (n as Text).length; }
  for (const { node, from } of nodes) {
    const to = from + node.length;
    if (to <= at.start || from >= at.end) continue;
    const s = Math.max(at.start, from) - from;
    const e = Math.min(at.end, to) - from;
    let target = node;
    if (s > 0) target = node.splitText(s);
    if (e - s < target.length) target.splitText(e - s);
    const m = document.createElement('mark');
    m.className = `hl hl--${color}${hasNote ? ' hl--note' : ''}`;
    m.dataset['hl'] = id;
    target.parentNode!.insertBefore(m, target);
    m.appendChild(target);
  }
}

/** Remove every highlight mark, restoring the original text nodes. */
export function unmarkAll(root: HTMLElement): void {
  const marks = root.querySelectorAll('mark.hl');
  marks.forEach((m) => { const p = m.parentNode!; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); });
  if (marks.length) root.normalize();
}

/** True when motion should be skipped: OS setting, the Settings switch, or a tool page (?theme=…). */
export function motionOff(): boolean {
  const d = document.documentElement.dataset;
  return d['motion'] === 'reduce' || d['tool'] === '1' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}
