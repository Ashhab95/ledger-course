/** /dev/diagrams — renders every ```diagram fence of the sample lesson (and any ?lesson=NN) in a standalone page with a theme toggle. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.js';
import { lessonAvailable, lessonMeta } from './curriculum.js';
import { renderDiagramSafe } from '../../diagrams/src/index.js';

export function extractDiagramFences(md: string): string[] {
  const out: string[] = [];
  const re = /```diagram[^\n]*\n([\s\S]*?)\n```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push(m[1]);
  return out;
}

/** `colWidth` emulates the real lesson column (≈530px at 1440, ≈487px at 1024) for the render-check. */
export function devDiagramsHtml(lessonId?: string, theme: 'dark' | 'light' = 'dark', colWidth?: number): string {
  const meta = lessonMeta(lessonId ?? 'sample');
  const file = meta && lessonAvailable(meta) ? path.join(meta.dir, 'lesson.md') : path.join(PATHS.sample, 'lesson.md');
  const md = readFileSync(file, 'utf8');
  const specs = extractDiagramFences(md);
  const palette = readFileSync(PATHS.diagramsCss, 'utf8');
  const figures = specs.map((json, i) => {
    let spec: unknown;
    try { spec = JSON.parse(json); } catch (e) { return `<div class="dk-error"><strong>Diagram ${i + 1}</strong>: JSON parse error — ${(e as Error).message}</div>`; }
    const { html, result } = renderDiagramSafe(spec, { idPrefix: `dev-${i}` });
    const type = (spec as { type?: string }).type ?? '?';
    return `<section class="fig"><div class="fig__meta"><span class="tag">${type}</span>${result.ok ? '' : `<span class="tag tag--err">${result.errors.length} error(s)</span>`}</div>${html}</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8">
<title>Diagram kit — ${specs.length} figures</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${palette}
:root { --surface-figure: #0a0a0a; --bg: #000000; --fg: #f5f5f7; --muted: #a1a1a6; --card: #0a0a0a; --rule: rgba(255,255,255,0.14); color-scheme: dark; }
html[data-theme="light"] { --surface-figure: #ffffff; --bg: #f7f7f8; --fg: #15181d; --muted: #5a6472; --card: #ffffff; --rule: #d0d4da; color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.6 -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, Inter, sans-serif; -webkit-font-smoothing: antialiased; }
header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 16px; padding: 12px 24px; background: color-mix(in srgb, var(--bg) 85%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--rule); }
header h1 { font-size: 15px; font-weight: 600; margin: 0; }
header .sp { flex: 1; }
button { font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 6px; border: 1px solid var(--rule); background: var(--card); color: var(--fg); cursor: pointer; }
button:hover { border-color: var(--muted); }
main { max-width: ${colWidth ? `${colWidth}px` : '70ch'}; margin: 0 auto; padding: 24px 0 80px; }
.fig { margin: 0 0 40px; }
.fig__meta { display: flex; gap: 8px; margin-bottom: 4px; }
.tag { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); border: 1px solid var(--rule); border-radius: 999px; padding: 1px 8px; }
.tag--err { color: var(--dk-accent); border-color: var(--dk-accent); }
.dk-figure .dk-svg { border: 1px solid var(--rule); }
.dk-figure .dk-scroll { outline: 1px dashed transparent; }
main[data-col] { outline: 1px dashed var(--rule); }
</style>
</head>
<body>
<header><h1>Diagram kit · ${specs.length} figures from ${path.basename(path.dirname(file))}</h1><span class="sp"></span>
<button id="toggle" type="button">Toggle theme</button></header>
<main${colWidth ? ` data-col="${colWidth}"` : ''}>${figures}</main>
<script>
document.getElementById('toggle').addEventListener('click', () => {
  const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'light' ? 'dark' : 'light';
  history.replaceState(null, '', '?theme=' + h.dataset.theme + (location.search.match(/lesson=([^&]+)/) ? '&lesson=' + location.search.match(/lesson=([^&]+)/)[1] : ''));
});
</script>
</body>
</html>`;
}
