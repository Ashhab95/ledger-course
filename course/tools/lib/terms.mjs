// Shared by terms-first-use.mjs (the cold reader's list) and the validator's density lint.
// Deterministic text scan of a lesson body: every inline-code token, CLI flag and bold term in reading order, the line
// of its first appearance, the paragraphs they sit in, and sentences that name several flags in a row.

import { fenceTracker } from './fences.mjs';

const SHELL_LANGS = new Set(['sh', 'bash', 'shell', 'zsh', 'console', 'terminal', 'shellsession']);
/** -q, --also-make, -Dmaven=3.9.15, -pl … (a dash that starts a word, then a letter). */
export const FLAG_RE = /(?<![\w`.:/=-])--?[A-Za-z][\w.:-]*(?:=[^\s`'"|)]+)?/g;
const isFlag = (s) => /^--?[A-Za-z][\w.:-]*(=\S+)?$/.test(s);
/** Bold run-in labels the boxes use; they are not terms. */
const LABELS = new Set(['solution.', 'predict first.', 'where to look.', 'look at', 'checked:', 'note.', 'why.', 'revert.', 'revert this before you continue.']);

/** Remove the YAML frontmatter; returns the body lines and the 1-based line number of the first one. */
export function splitBody(raw) {
  const lines = raw.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { lines, first: 1 };
  const close = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  return close === -1 ? { lines, first: 1 } : { lines: lines.slice(close + 1), first: close + 2 };
}

/**
 * @param {string[]} lines body lines  @param {number} first line number of lines[0]
 * @returns {{ terms: Array<{kind:'code'|'flag'|'bold', text:string, line:number, first:boolean, where:'prose'|'command'|'title'}>,
 *             paragraphs: Array<{start:number, end:number, text:string, section:string, codes:string[], bolds:string[], fresh:string[]}>,
 *             flagRuns: Array<{line:number, flags:string[], sentence:string}> }}
 */
export function scanTerms(lines, first = 1) {
  const terms = [];
  const seen = new Set();
  const paragraphs = [];
  const flagRuns = [];
  let fence = null; // { opened, lang }
  const fences = fenceTracker();
  let para = null;
  let section = '(opening)';
  const add = (kind, text, line, where) => {
    const t = text.trim();
    if (!t) return undefined;
    const key = `${kind === 'bold' ? 'b' : 'c'}:${t}`;
    const isFirst = !seen.has(key);
    seen.add(key);
    const term = { kind, text: t, line, first: isFirst, where };
    terms.push(term);
    return term;
  };
  const closePara = () => { if (para) { paragraphs.push(para); para = null; } };
  const inline = (text, line, where) => {
    const found = [];
    const re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[1] !== undefined) {
        const code = m[1];
        found.push(add(isFlag(code.trim()) ? 'flag' : 'code', code, line, where));
        if (!isFlag(code.trim())) for (const f of code.match(FLAG_RE) ?? []) found.push(add('flag', f, line, where));
      } else if (!LABELS.has(m[2].trim().toLowerCase())) {
        // a bold span that only wraps code (**`@Lock`**) is the code token, already listed by its own match
        const inner = m[2].replace(/`[^`]*`/g, '').trim();
        if (inner) found.push(add('bold', m[2].replace(/`/g, ''), line, where));
        for (const c of m[2].match(/`([^`]+)`/g) ?? []) found.push(add(isFlag(c.slice(1, -1)) ? 'flag' : 'code', c.slice(1, -1), line, where));
      }
    }
    // flags written bare in prose ("pass -q to quieten it")
    for (const f of text.replace(/`[^`\n]*`/g, ' ').match(FLAG_RE) ?? []) found.push(add('flag', f, line, where));
    return found.filter(Boolean);
  };

  lines.forEach((raw, i) => {
    const line = first + i;
    if (fence) {
      if (fences.closes(raw, fence.opened)) { fence = null; return; }
      if (SHELL_LANGS.has(fence.lang) || (fence.lang === 'text' && /^\s*\$ /.test(raw))) for (const f of raw.match(FLAG_RE) ?? []) add('flag', f, line, 'command');
      return;
    }
    // a fence indented under a list item (recipe steps 10 and up put their content at column 4) is still a fence
    const fo = fences.open(raw);
    if (fo) { closePara(); fence = { opened: fo, lang: fo.info.trim().split(/\s+/)[0].toLowerCase() }; return; }
    fences.see(raw);
    const text = raw.trim();
    if (!text || text === '---') { closePara(); return; }
    const callout = /^:::([a-z]*)\s*(.*)$/.exec(text);
    if (callout) { closePara(); if (callout[2]) inline(callout[2], line, 'title'); return; }
    const heading = /^#{1,6}\s+(.*)$/.exec(text);
    if (heading) { closePara(); if (/^#{2}\s/.test(text)) section = heading[1].replace(/[`*]/g, ''); inline(heading[1], line, 'title'); return; }
    if (/^\|/.test(text)) { closePara(); inline(text, line, 'prose'); return; } // table rows are listed, not counted as a paragraph
    const found = inline(text, line, 'prose');
    // a new list item starts a new unit: "- **term.** sentence"
    if (para && /^(\d+[.)]|[-*+])\s/.test(text)) closePara();
    para ??= { start: line, end: line, text: '', section, codes: [], bolds: [], fresh: [] };
    para.end = line;
    para.text += (para.text ? ' ' : '') + text;
    for (const t of found) {
      (t.kind === 'bold' ? para.bolds : para.codes).push(t.text);
      if (t.first && !/^[\d.,:%+\-\s]+$/.test(t.text)) para.fresh.push(t.text); // a bare number or version is a value, not a term
    }
    // sentences that name three or more different flags
    for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z`(])/)) {
      // flags named on their own (`-q` silences…, or bare in prose); a whole command in one code span is not an explanation of its flags
      const flags = [...new Set((s.replace(/`[^`\n]*`/g, ' ').match(FLAG_RE) ?? []).concat([...s.matchAll(/`(--?[A-Za-z][^`\s]*)`/g)].map((m) => m[1])))];
      if (flags.length >= 3) flagRuns.push({ line, flags, sentence: s.length > 160 ? `${s.slice(0, 157)}…` : s });
    }
  });
  closePara();
  return { terms, paragraphs, flagRuns };
}

/** Paragraphs that introduce more than `max` new code tokens or bold terms at once. */
export function denseParagraphs(scan, max) {
  return scan.paragraphs.filter((p) => new Set(p.fresh).size > max).map((p) => ({ line: p.start, section: p.section, count: new Set(p.fresh).size, terms: [...new Set(p.fresh)], text: p.text.length > 110 ? `${p.text.slice(0, 107)}…` : p.text }));
}
