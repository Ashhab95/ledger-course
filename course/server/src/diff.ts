/** Parse a unified diff into files/hunks and highlight each line with shiki (per-file language from the extension). */
import path from 'node:path';
import { escapeHtml, highlightLines, wrapLine } from './markdown.js';

export interface DiffLine {
  kind: 'add' | 'del' | 'ctx' | 'meta';
  oldNo: number | null;
  newNo: number | null;
  text: string;
  /** Highlighted HTML with the leading indentation removed … */
  html: string;
  /** … and that indentation as a count of spaces (the UI turns it into a hanging indent, so wrapped lines stay inside it). */
  ind: number;
}
export interface DiffHunk { header: string; lines: DiffLine[] }
export interface DiffFile {
  oldPath: string;
  newPath: string;
  status: 'added' | 'deleted' | 'modified' | 'renamed';
  binary: boolean;
  additions: number;
  deletions: number;
  lang: string;
  hunks: DiffHunk[];
}

const EXT_LANG: Record<string, string> = {
  '.java': 'java', '.xml': 'xml', '.pom': 'xml', '.ts': 'typescript', '.mts': 'typescript', '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.json': 'json', '.yaml': 'yaml', '.yml': 'yaml', '.sh': 'bash', '.bash': 'bash', '.zsh': 'bash', '.html': 'html', '.css': 'css', '.scss': 'css',
  '.sql': 'sql', '.properties': 'properties', '.md': 'markdown', '.toml': 'toml', '.kt': 'kotlin', '.gradle': 'groovy', '.ini': 'ini', '.env': 'ini',
};

export function langFor(file: string): string {
  const base = path.basename(file);
  if (base === 'Dockerfile') return 'dockerfile';
  if (base === 'mvnw') return 'bash';
  if (base.startsWith('.env')) return 'ini';
  return EXT_LANG[path.extname(base).toLowerCase()] ?? 'text';
}

export function parseUnifiedDiff(raw: string): DiffFile[] {
  const files: DiffFile[] = [];
  const lines = raw.split('\n');
  let cur: DiffFile | undefined;
  let hunk: DiffHunk | undefined;
  let oldNo = 0, newNo = 0;
  if (lines.at(-1) === '') lines.pop(); // the text ends with a newline: that is not an empty context line
  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
      cur = { oldPath: m?.[1] ?? '', newPath: m?.[2] ?? '', status: 'modified', binary: false, additions: 0, deletions: 0, lang: langFor(m?.[2] ?? ''), hunks: [] };
      files.push(cur);
      hunk = undefined;
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('new file mode')) { cur.status = 'added'; continue; }
    if (line.startsWith('deleted file mode')) { cur.status = 'deleted'; continue; }
    if (line.startsWith('rename from') || line.startsWith('rename to') || line.startsWith('similarity index')) { cur.status = 'renamed'; continue; }
    if (line.startsWith('Binary files')) { cur.binary = true; continue; }
    if (line.startsWith('index ') || line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('old mode') || line.startsWith('new mode')) continue;
    if (line.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      oldNo = Number(m?.[1] ?? 1);
      newNo = Number(m?.[2] ?? 1);
      hunk = { header: line, lines: [] };
      cur.hunks.push(hunk);
      continue;
    }
    if (!hunk) continue;
    if (line.startsWith('\\ No newline')) continue; // git's marker, not a line of the file
    const c = line[0];
    const text = line.slice(1);
    if (c === '+') { hunk.lines.push({ kind: 'add', oldNo: null, newNo: newNo++, text, html: '', ind: 0 }); cur.additions++; }
    else if (c === '-') { hunk.lines.push({ kind: 'del', oldNo: oldNo++, newNo: null, text, html: '', ind: 0 }); cur.deletions++; }
    else if (c === ' ' || line === '') { hunk.lines.push({ kind: 'ctx', oldNo: oldNo++, newNo: newNo++, text, html: '', ind: 0 }); }
  }
  // highlight per hunk so the token stream is contiguous enough for sensible colours
  for (const f of files) {
    for (const h of f.hunks) {
      const code = h.lines.filter((l) => l.kind !== 'meta');
      const html = highlightLines(code.map((l) => l.text).join('\n') + '\n', f.lang);
      code.forEach((l, i) => { const w = wrapLine(l.text, html[i] ?? escapeHtml(l.text), { comments: false }); l.html = w.inner; l.ind = w.ind; });
    }
  }
  return files;
}
