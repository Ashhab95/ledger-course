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

export const CALLOUTS: Record<string, string> = {
  keyidea: 'Key idea',
  intuition: 'Intuition',
  jargon: 'Jargon',
  definition: 'Definition',
  gotcha: 'Gotcha',
  recipe: 'Recipe',
  worked: 'Worked example',
  docs: 'From the docs',
};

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
  tokens: Token[];
}

/** Code block wrapper with language label + copy button (the UI wires the button). */
function codeBlock(code: string, lang: string | undefined, meta?: string): string {
  const l = resolveLang(lang);
  const label = (lang ?? '').trim().split(/\s+/)[0] || 'text';
  const title = meta ? `<span class="code-block__title">${escapeHtml(meta)}</span>` : '';
  return `<div class="code-block" data-lang="${escapeHtml(l)}"><div class="code-block__bar"><span class="code-block__lang">${escapeHtml(label)}</span>${title}<button type="button" class="code-copy" data-copy aria-label="Copy code to clipboard">Copy</button></div>${highlightCode(code, lang)}</div>`;
}

export function renderMarkdown(md: string, opts: { idPrefix?: string } = {}): RenderedMarkdown {
  const toc: TocEntry[] = [];
  const usedIds = new Map<string, number>();
  let diagrams = 0;
  const diagramErrors: string[] = [];

  const calloutExt = {
    name: 'callout',
    level: 'block' as const,
    start(src: string) {
      const m = /(^|\n):::[a-z]/.exec(src);
      return m ? m.index + (m[1] ? 1 : 0) : undefined;
    },
    tokenizer(this: { lexer: { blockTokens(src: string, tokens?: Token[]): Token[] } }, src: string): CalloutToken | undefined {
      const m = /^:::([a-z]+)([^\n]*)\n([\s\S]*?)\n:::[ \t]*(?:\n+|$)/.exec(src);
      if (!m) return undefined;
      const token: CalloutToken = { type: 'callout', raw: m[0], kind: m[1], title: m[2].trim(), tokens: [] };
      this.lexer.blockTokens(m[3], token.tokens);
      return token;
    },
    renderer(this: { parser: { parse(tokens: Token[]): string } }, token: Tokens.Generic): string {
      const t = token as CalloutToken;
      const kind = CALLOUTS[t.kind] ? t.kind : 'note';
      const base = CALLOUTS[t.kind] ?? t.kind;
      let tab = escapeHtml(base);
      let extra = '';
      if (t.title) {
        if (/^https?:\/\//.test(t.title)) {
          extra = `<a class="callout__source" href="${escapeHtml(t.title)}" target="_blank" rel="noopener noreferrer">source ↗</a>`;
        } else {
          tab += ` <span class="callout__sub">· ${escapeHtml(t.title)}</span>`;
        }
      }
      return `<aside class="callout callout--${kind}"><div class="callout__tab">${tab}</div>${extra}<div class="callout__body">${this.parser.parse(t.tokens)}</div></aside>\n`;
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
        return `<h${depth} id="${id}">${inner}<a class="heading-anchor" href="#${id}" aria-label="Link to this section">#</a></h${depth}>\n`;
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

  const html = marked.parse(md, { async: false }) as string;
  return { html, toc, diagrams, diagramErrors };
}
