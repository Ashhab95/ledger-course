// Code-fence recognition shared by the validator's Markdown scan and the term scan.
//
// CommonMark lets a fence be indented 0–3 spaces relative to its CONTAINER. At the top level that is columns 0–3, but
// inside a list item the container starts at the item's content column: under "10. " that is column 4, so a fence there
// is indented 4+ spaces and is still a fence (marked renders it as one). Reading such a fence as prose made the term
// scan list every identifier of the code as a "new term" and count the code as words.

const ITEM_RE = /^( *)(\d{1,9}[.)]|[-*+])( +)\S/;
const FENCE_RE = /^( *)(`{3,}|~{3,})(.*)$/;

/** Tracks whether the scan is inside a list, so indented fences in list items are recognised. One tracker per document. */
export function fenceTracker() {
  let deepest = null; // content column of the deepest item of the list we are in; null outside a list
  return {
    /** Call for every line that is NOT inside a fence, before asking `open` about later lines. */
    see(line) {
      const item = ITEM_RE.exec(line);
      if (item) { deepest = Math.max(deepest ?? 0, item[1].length + item[2].length + item[3].length); return; }
      // a non-blank line at column 0 that is not an item ends the list (a lazy continuation line is rare enough to ignore)
      if (line.trim() && !/^ /.test(line)) deepest = null;
    },
    /** `{ indent, fence, info }` when the line opens a code fence here, else null. */
    open(line) {
      const m = FENCE_RE.exec(line);
      if (!m) return null;
      const indent = m[1].length;
      if (indent > 3 && !(deepest !== null && indent <= deepest + 3)) return null; // an indented code block, not a fence
      if (m[2][0] === '`' && m[3].includes('`')) return null; // inline code that happens to start the line
      return { indent, fence: m[2], info: m[3] };
    },
    /** True when the line closes the fence `open` returned (same character, at least as long, no deeper than it by 3). */
    closes(line, opened) {
      const m = /^( *)(`{3,}|~{3,})[ \t]*$/.exec(line);
      return !!m && m[2][0] === opened.fence[0] && m[2].length >= opened.fence.length && m[1].length <= opened.indent + 3;
    },
    /** A code line with the fence's own indentation removed. */
    strip(line, opened) {
      let n = 0;
      while (n < opened.indent && line[n] === ' ') n++;
      return line.slice(n);
    },
  };
}
