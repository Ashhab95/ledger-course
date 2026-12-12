/**
 * Lesson Markdown pipeline: marked + custom block directives (:::keyidea … :::), ```diagram fences → the diagram kit,
 * code fences → shiki dual-theme highlighting (CSS variables), heading ids, external links in new tabs.
 */
import { Marked, type Token, type Tokens } from 'marked';
import { type Highlighter, createHighlighter } from 'shiki';
import { renderDiagramSafe } from '../../diagrams/src/index.js';

export const SHIKI_THEMES = { dark: 'one-dark-pro', light: 'one-light' } as const;
const LANGS = ['java', 'xml', 'typescript', 'javascript', 'json', 'yaml', 'bash', 'shellscript', 'html', 'css', 'sql', 'properties', 'diff', 'http', 'markdown', 'angular-html', 'angular-ts', 'jsonc', 'toml', 'dockerfile', 'ini', 'groovy', 'kotlin', 'tsx', 'jsx'];
const LANG_ALIASES: Record<string, string> = { sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', ts: 'typescript', js: 'javascript', yml: 'yaml', text: 'text', txt: 'text', plain: 'text', jsonl: 'json', pom: 'xml', env: 'ini', conf: 'ini', mvn: 'bash' };

/** Tab label of each titled box (CLAUDE.md "PROF-NOTES STYLE"). `gotcha` is an alias of `trap`; unknown names render as a neutral note. */
export const CALLOUTS: Record<string, string> = {
  keyidea: 'Key concept',
  intuition: 'Intuition',
  jargon: 'Jargon',
  definition: 'Definition',
  gotcha: 'Common trap',
  trap: 'Common trap',
  recipe: 'Recipe',
  worked: 'Worked example',
  yourturn: 'Your turn',
  tryit: 'Try it on the running app',
  docs: 'From the docs',
  questions: 'Three questions',
  answers: 'Answers',
};
/** Fences rendered as dark terminal blocks in both themes (commands and their output). */
const TERMINAL_LANGS = new Set(['console', 'terminal', 'output', 'shell-session', 'session', 'bash', 'sh', 'zsh', 'shell']);

let highlighter: Highlighter | undefined;

export async function initMarkdown(): Promise<void> {
  if (highlighter) return;
  highlighter = await createHighlighter({ themes: [SHIKI_THEMES.dark, SHIKI_THEMES.light], langs: LANGS });
}

function resolveLang(lang: string | undefined): string {
  const l = (lang ?? '').trim().toLowerCase().split(/\s+/)[0] ?? '';
  const mapped = LANG_ALIASES[l] ?? l;
  if (!mapped) return 'text';
  if (mapped === 'text') return 'text';
  return highlighter?.getLoadedLanguages().includes(mapped) ? mapped : 'text';
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Highlight a code block as <pre class="shiki …"> with dual-theme CSS variables (no inline default colour). */
export function highlightCode(code: string, lang?: string): string {
  const l = resolveLang(lang);
  if (!highlighter || l === 'text') {
    const lines = code.replace(/\n$/, '').split('\n').map((ln) => `<span class="line">${escapeHtml(ln)}</span>`).join('\n');
    return `<pre class="shiki shiki-plain"><code>${lines}</code></pre>`;
  }
  return highlighter.codeToHtml(code.replace(/\n$/, ''), { lang: l, themes: SHIKI_THEMES, defaultColor: false });
}

/** Lesson code blocks: every line is a block element (soft wrap with a hanging indent), so the newlines between lines go. */
function blockLines(html: string): string {
  return html.replace(/<\/span>\n<span class="line">/g, '</span><span class="line">');
}

/** Per-line highlighted HTML (inner content of each <span class="line">), used by the diff view. */
export function highlightLines(code: string, lang?: string): string[] {
  const html = highlightCode(code.endsWith('\n') ? code : code + '\n', lang);
  const m = /<code[^>]*>([\s\S]*?)<\/code>/.exec(html);
  const inner = m ? m[1] : escapeHtml(code);
  const parts = inner.split(/<span class="line">/).slice(1).map((p) => p.replace(/<\/span>\s*$/, ''));
  const srcLines = code.replace(/\n$/, '').split('\n');
  while (parts.length < srcLines.length) parts.push(escapeHtml(srcLines[parts.length] ?? ''));
  return parts.slice(0, srcLines.length);
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 64) || 'section';
}

export interface TocEntry { id: string; text: string; depth: number }
export interface RenderedMarkdown {
  html: string;
  toc: TocEntry[];
  diagrams: number;
  diagramErrors: string[];
}

interface CalloutToken extends Tokens.Generic {
  type: 'callout';
  kind: string;
  title: string;
  titleTokens: Token[];
  tokens: Token[];
  /** :::yourturn — the part after the first line that is exactly `---` (outside code fences). */
  solution?: Token[];
}

/** Code block wrapper with a header bar (file name or language + copy button; the UI wires the button). */
function codeBlock(code: string, lang: string | undefined, meta?: string): string {
  const l = resolveLang(lang);
  const label = (lang ?? '').trim().split(/\s+/)[0] || 'text';
  const terminal = TERMINAL_LANGS.has(label.toLowerCase());
  const name = meta ? `<span class="code-block__title">${escapeHtml(meta)}</span>` : `<span class="code-block__lang">${escapeHtml(terminal ? 'terminal' : label)}</span>`;
  const body = terminal ? terminalLines(code) : blockLines(highlightCode(code, lang));
  return `<div class="code-block${terminal ? ' code-block--terminal' : ''}" data-lang="${escapeHtml(l)}"><div class="code-block__bar">${name}<button type="button" class="code-copy" data-copy aria-label="Copy code to clipboard">Copy</button></div>${body}</div>`;
}

/** Terminal blocks are not syntax-highlighted (a shell grammar miscolours program output): prompts are dimmed, commands bright, output plain. */
function terminalLines(code: string): string {
  const lines = code.replace(/\n$/, '').split('\n').map((ln) => {
    const m = /^(\s*[$#>] )(.*)$/.exec(ln);
    if (m) return `<span class="line term-cmd"><span class="term-prompt">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}</span>`;
    return `<span class="line">${escapeHtml(ln)}</span>`;
  }).join('');
  return `<pre class="shiki shiki-plain"><code>${lines}</code></pre>`;
}

/** Split a :::yourturn body at the first line that is exactly `---` and not inside a code fence. */
export function splitSolution(body: string): { question: string; solution?: string } {
  const lines = body.split('\n');
  let fence: { ch: string; len: number } | undefined;
  for (let i = 0; i < lines.length; i++) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(lines[i]);
    if (fence) {
      if (m && m[1][0] === fence.ch && m[1].length >= fence.len && /^ {0,3}(`{3,}|~{3,})[ \t]*$/.test(lines[i])) fence = undefined;
      continue;
    }
    if (m) { fence = { ch: m[1][0], len: m[1].length }; continue; }
    if (/^---[ \t]*$/.test(lines[i])) return { question: lines.slice(0, i).join('\n'), solution: lines.slice(i + 1).join('\n') };
  }
  return { question: body };
}

export interface RenderOptions {
  idPrefix?: string;
  /** Lesson number used for "Worked example N.M", "Your turn N.M" and section numbers (the sample uses 0). */
  lessonNo?: number;
}

export function renderMarkdown(md: string, opts: RenderOptions = {}): RenderedMarkdown {
  const toc: TocEntry[] = [];
  const usedIds = new Map<string, number>();
  let diagrams = 0;
  const diagramErrors: string[] = [];
  const N = opts.lessonNo ?? 0;
  const counters = { worked: 0, yourturn: 0, h2: 0, h3: 0 };

  type P = { parser: { parse(tokens: Token[]): string; parseInline(tokens: Token[]): string } };
  /** The first ordered list of a :::questions / :::answers body as item HTML, plus the HTML of everything after it. */
  const listAndRest = (self: P, tokens: Token[]): { items: string[]; rest: string } => {
    const i = tokens.findIndex((t) => t.type === 'list');
    if (i < 0) return { items: [], rest: self.parser.parse(tokens) };
    const list = tokens[i] as Tokens.List;
    const items = list.items.map((it) => self.parser.parse(it.tokens).trim());
    return { items, rest: self.parser.parse(tokens.filter((_, k) => k !== i)) };
  };
  const stripP = (html: string) => html.replace(/^<p>([\s\S]*?)<\/p>\s*$/, '$1');

  const calloutExt = {
    name: 'callout',
    level: 'block' as const,
    start(src: string) {
      const m = /(^|\n):::[a-z]/.exec(src);
      return m ? m.index + (m[1] ? 1 : 0) : undefined;
    },
    tokenizer(this: { lexer: { blockTokens(src: string, tokens?: Token[]): Token[]; inlineTokens(src: string, tokens?: Token[]): Token[] } }, src: string): CalloutToken | undefined {
      const m = /^:::([a-z]+)([^\n]*)\n([\s\S]*?)\n:::[ \t]*(?:\n+|$)/.exec(src);
      if (!m) return undefined;
      const title = m[2].trim();
      const token: CalloutToken = { type: 'callout', raw: m[0], kind: m[1], title, titleTokens: [], tokens: [] };
      if (title && !/^https?:\/\//.test(title)) token.titleTokens = this.lexer.inlineTokens(title);
      if (m[1] === 'yourturn') {
        // split on the RAW text: a `---` right under a paragraph must never become a setext heading
        const { question, solution } = splitSolution(m[3]);
        this.lexer.blockTokens(question.trimEnd() + '\n', token.tokens);
        if (solution !== undefined) { token.solution = []; this.lexer.blockTokens(solution.replace(/^\n+/, ''), token.solution); }
      } else {
        this.lexer.blockTokens(m[3], token.tokens);
      }
      return token;
    },
    renderer(this: P, token: Tokens.Generic): string {
      const t = token as CalloutToken;
      const known = !!CALLOUTS[t.kind];
      const kind = !known ? 'note' : t.kind === 'gotcha' ? 'trap' : t.kind;
      const titleHtml = t.titleTokens.length ? this.parser.parseInline(t.titleTokens) : '';
      const source = /^https?:\/\//.test(t.title) ? `<a class="callout__source ext" href="${escapeHtml(t.title)}" target="_blank" rel="noopener noreferrer">source</a>` : '';

      if (kind === 'questions') {
        const { items, rest } = listAndRest(this, t.tokens);
        const cards = items.map((html, i) => {
          const inner = stripP(html);
          const m = /^<strong>([\s\S]*?)<\/strong>\s*([\s\S]*)$/.exec(inner);
          const title = m ? m[1].replace(/[.:]\s*$/, '') : '';
          const body = m ? m[2] : inner;
          return `<article class="qcard"><p class="qcard__n">Question ${i + 1}</p>${title ? `<p class="qcard__title">${title}</p>` : ''}<div class="qcard__body"><p>${body}</p></div></article>`;
        }).join('');
        return `<section class="questions" aria-label="Three questions"><p class="questions__eyebrow">Three questions <span>· write your guess down first</span></p><div class="questions__grid">${cards}</div>${rest ? `<div class="questions__teaser">${rest}</div>` : ''}</section>\n`;
      }
      if (kind === 'answers') {
        const { items, rest } = listAndRest(this, t.tokens);
        const lis = items.map((html) => `<li>${html}</li>`).join('');
        return `<section class="answers" aria-label="Answers to the three questions"><p class="answers__eyebrow">Answers <span>· as of this lesson</span></p><p class="answers__title">What the app told us</p><ol class="answers__list">${lis}</ol>${rest ? `<div class="answers__moral">${rest}</div>` : ''}</section>\n`;
      }

      let label = escapeHtml(CALLOUTS[t.kind] ?? t.kind);
      if (kind === 'worked') label += ` ${N}.${++counters.worked}`;
      if (kind === 'yourturn') label += ` ${N}.${++counters.yourturn}`;
      let body = this.parser.parse(t.tokens);
      if (kind === 'tryit') body = body.replace(/<strong>(Predict first\.|Where to look\.)<\/strong>/g, '<strong class="lead">$1</strong>');
      if (kind === 'worked') body = body.replace(/<strong>(Solution\.)<\/strong>/g, '<strong class="lead">$1</strong>');
      let extra = '';
      if (kind === 'yourturn' && t.solution) {
        extra = `<details class="solution"><summary><span class="solution__show">Show solution</span><span class="solution__hide">Hide solution</span></summary><div class="solution__body">${this.parser.parse(t.solution)}</div></details>`;
      }
      if (kind === 'trap') {
        // no tab: a left bar and the misconception as the title line
        return `<aside class="callout callout--trap"><p class="callout__trap-title">Common trap${titleHtml ? `: <span>${titleHtml}</span>` : ''}</p><div class="callout__body">${body}</div></aside>\n`;
      }
      const tab = `<div class="callout__tab"><span class="callout__kind">${label}</span>${titleHtml ? `<span class="callout__title">${titleHtml}</span>` : ''}</div>`;
      return `<aside class="callout callout--${kind}">${tab}${source}<div class="callout__body">${body}</div>${extra}</aside>\n`;
    },
  };

  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    extensions: [calloutExt],
    renderer: {
      code({ text, lang }: Tokens.Code): string {
        const first = (lang ?? '').trim();
        const [name, ...rest] = first.split(/\s+/);
        if (name === 'diagram') {
          diagrams++;
          let spec: unknown;
          try {
            spec = JSON.parse(text);
          } catch (e) {
            const msg = `diagram JSON could not be parsed: ${(e as Error).message}`;
            diagramErrors.push(msg);
            return `<div class="dk-error" role="alert"><strong>Diagram error</strong><ul><li>${escapeHtml(msg)}</li></ul></div>\n`;
          }
          const fig = (spec as { figure?: string })?.figure ?? String(diagrams);
          const { html, result } = renderDiagramSafe(spec, { idPrefix: `${opts.idPrefix ?? 'fig'}-${fig}-${diagrams}` });
          if (!result.ok) diagramErrors.push(...result.errors.map((e) => `figure ${fig}: ${e}`));
          return html + '\n';
        }
        return codeBlock(text, name, rest.join(' ') || undefined) + '\n';
      },
      heading(this: { parser: { parseInline(tokens: Token[]): string } }, { tokens, depth, text }: Tokens.Heading): string {
        const inner = this.parser.parseInline(tokens);
        let id = slugify(text);
        const n = usedIds.get(id) ?? 0;
        usedIds.set(id, n + 1);
        if (n > 0) id = `${id}-${n + 1}`;
        if (depth >= 2 && depth <= 3) toc.push({ id, text: text.replace(/[`*_]/g, ''), depth });
        // sections are numbered like the notes' chapters: 17.1, 17.2 … and 17.2.1 for sub-sections
        let no = '';
        if (!/^\d/.test(text)) {
          if (depth === 2) { counters.h2++; counters.h3 = 0; no = `${N}.${counters.h2}`; }
          else if (depth === 3 && counters.h2 > 0) { counters.h3++; no = `${N}.${counters.h2}.${counters.h3}`; }
        }
        const num = no ? `<span class="sec-no">${no}</span> ` : '';
        return `<h${depth} id="${id}">${num}${inner}<a class="heading-anchor" href="#${id}" aria-label="Link to this section">#</a></h${depth}>\n`;
      },
      link(this: { parser: { parseInline(tokens: Token[]): string } }, { href, title, tokens }: Tokens.Link): string {
        const inner = this.parser.parseInline(tokens);
        const t = title ? ` title="${escapeHtml(title)}"` : '';
        if (/^https?:\/\//i.test(href)) {
          return `<a href="${escapeHtml(href)}"${t} target="_blank" rel="noopener noreferrer" class="ext">${inner}</a>`;
        }
        return `<a href="${escapeHtml(href)}"${t}>${inner}</a>`;
      },
      table(this: { parser: { parseInline(tokens: Token[]): string } }, token: Tokens.Table): string {
        const cell = (c: Tokens.TableCell, tag: 'th' | 'td') => {
          const align = c.align ? ` style="text-align:${c.align}"` : '';
          return `<${tag}${align}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        };
        const head = `<thead><tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr></thead>`;
        const body = `<tbody>${token.rows.map((r) => `<tr>${r.map((c) => cell(c, 'td')).join('')}</tr>`).join('')}</tbody>`;
        return `<div class="table-wrap"><table>${head}${body}</table></div>\n`;
      },
    },
  });

  let html = marked.parse(md, { async: false }) as string;
  // "## Takeaways" → numbered 01/02/03 statements; "## Suggested reading" → annotated reading list
  html = html.replace(/(<h2 id="takeaways[^"]*">[\s\S]*?<\/h2>\s*)<ol>/, '$1<ol class="takeaways">');
  html = html.replace(/(<h2 id="suggested-reading[^"]*">[\s\S]*?<\/h2>\s*)<ul>/, '$1<ul class="reading">');
  return { html, toc, diagrams, diagramErrors };
}
