/**
 * Print layout for lessons: a standalone HTML document (no app shell) that Chromium turns into a PDF.
 *   GET /print/lesson/:id?theme=light|dark&solutions=end|inline|none
 *   GET /print/book?theme=…&solutions=…          cover + contents by phase + every written lesson
 * The document reuses the app's stylesheet for the lesson blocks and the diagram palette, then lays the lesson out for
 * A4 paper. A small inline script moves "Your turn" solutions to a Solutions section, keeps short blocks unbroken and
 * sets window.__printReady. course/tools/pdf.mjs drives it; the page also prints correctly from any browser.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.js';
import { curriculum, lessonAvailable, lessonMeta, orderedLessons, type LessonMeta } from './curriculum.js';
import { getLesson, readQuiz } from './lessons.js';
import { escapeHtml, renderInline } from './markdown.js';

export type PrintTheme = 'light' | 'dark';
export type PrintSolutions = 'end' | 'inline' | 'none';
export interface PrintOptions { theme: PrintTheme; solutions: PrintSolutions }

/** A4 with these margins leaves a 180mm × 257mm text block (680 × 971 CSS px). */
export const PRINT_PAGE = { size: 'A4', marginTop: 20, marginBottom: 20, marginX: 15, contentWidthPx: 680, contentHeightPx: 971 } as const;

let cssCache: { key: string; css: string } | undefined;
/** The app's global stylesheet with the diagram palette inlined (the print page must not depend on a built UI). */
function appCss(): string {
  const main = path.join(PATHS.root, 'course', 'ui', 'src', 'styles.css');
  const key = `${statSync(main).mtimeMs}:${statSync(PATHS.diagramsCss).mtimeMs}`;
  if (cssCache?.key === key) return cssCache.css;
  const css = readFileSync(main, 'utf8').replace(/@import\s+['"][^'"]*palette\.css['"];?/, () => readFileSync(PATHS.diagramsCss, 'utf8'));
  cssCache = { key, css };
  return css;
}

const cssString = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
const MARGIN_BOXES = ['top-left-corner', 'top-left', 'top-center', 'top-right', 'top-right-corner', 'right-top', 'right-middle', 'right-bottom', 'bottom-right-corner', 'bottom-right', 'bottom-center', 'bottom-left', 'bottom-left-corner', 'left-bottom', 'left-middle', 'left-top'];

function pageCss(theme: PrintTheme, lessons: Array<{ id: string; title: string }>, bookTitle?: string): string {
  const bg = theme === 'dark' ? '#000000' : '#ffffff';
  const ink = theme === 'dark' ? '#a3acb9' : '#5a6472';
  // Chromium leaves the page margins unpainted (white). Every margin box gets the page colour, so a dark page is black
  // edge to edge; the running header and footer live in four of those boxes.
  const box = (name: string, extra = '') => `@${name} { content: ""; background: ${bg}; color: ${ink}; font: 8.5pt/1.2 "Helvetica Neue", Helvetica, Arial, sans-serif; ${extra} }`;
  const W = 210 - 2 * PRINT_PAGE.marginX; // width of the text block in mm
  const fill = MARGIN_BOXES.map((b) => box(b)).join(' ');
  const base = `@page { size: ${PRINT_PAGE.size}; margin: ${PRINT_PAGE.marginTop}mm ${PRINT_PAGE.marginX}mm ${PRINT_PAGE.marginBottom}mm; background: ${bg}; ${fill} }`;
  const footer = `@bottom-right { content: "Page " counter(page) " of " counter(pages); width: 40mm; vertical-align: top; padding-top: 6mm; text-align: right; } @bottom-left { content: ${cssString(bookTitle ?? 'Ledger course')}; width: ${W - 40}mm; vertical-align: top; padding-top: 6mm; text-align: left; white-space: nowrap; } @bottom-center { width: 0; }`;
  const named = lessons.map((l) => `@page lesson-${l.id} { @top-left { content: ${cssString(`Lesson ${l.id} — ${l.title}`)}; width: ${W}mm; vertical-align: bottom; padding-bottom: 6mm; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } @top-center { width: 0; } @top-right { width: 0; } ${footer} }\n.plesson[data-lesson="${l.id}"] { page: lesson-${l.id}; }`).join('\n');
  return `${base}\n@page front { }\n.pfront { page: front; }\n${named}`;
}

/** Print-only rules, applied on top of the app stylesheet. */
function printCss(theme: PrintTheme): string {
  return `
/* Static system fonts for the text: the app's default (-apple-system) is a variable font that Chromium can only embed
   as redrawn glyph outlines, once per page, which makes every PDF about 60% larger. Figures keep the font their label
   widths were measured with. */
:root:root { --sans: 'Helvetica Neue', Helvetica, Arial, sans-serif; --reading-font: var(--sans); --mono: Menlo, Monaco, 'Courier New', monospace; }
:root:root { --reading-size: 15px; --code-size: 11.5px; --reading-col: 100%; --track: 100%; --caption-size: 0.86em; --reading-lh: 1.5; background: var(--bg) !important; color: var(--text); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; height: auto; overflow: visible; }
body { background: var(--bg) !important; font-family: var(--sans); width: ${PRINT_PAGE.contentWidthPx}px; }
@media print { body { width: auto; } }
* { animation: none !important; transition: none !important; }
a { color: var(--accent); }

/* ---- lesson header (page 1): number, title, rule, where it sits */
.plesson { break-before: page; }
.plesson:first-of-type, .pfront + .plesson.is-first { break-before: auto; }
.phead { margin: 0 0 22px; }
.phead__eyebrow { margin: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
.phead__no { margin: 2px 0 2px; font-size: 64px; line-height: 1; font-weight: 800; letter-spacing: -0.03em; color: var(--accent); font-variant-numeric: tabular-nums; }
.phead__title { margin: 0; font-size: 27px; line-height: 1.15; font-weight: 650; letter-spacing: -0.02em; text-wrap: balance; color: var(--text); }
.phead__rule { width: 84px; height: 3px; margin: 14px 0 12px; border-radius: 2px; background: var(--accent-rule); }
.phead__meta { margin: 0; font-size: 11.5px; color: var(--text-2); }
.phead__docs { margin: 6px 0 0; padding: 0; list-style: none; font-size: 10.5px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 2px 14px; }
.phead__docs a { color: var(--text-2); text-decoration: none; }

/* ---- body: the lesson column IS the page */
.lesson-body { container-type: normal; }
.lesson-body > * { max-width: none !important; }
.lesson-body h2 { margin-top: 1.7em; }
.lesson-body h2, .lesson-body h3, .lesson-body h4, .psection__title, .pq__text { break-after: avoid; break-inside: avoid; }
.lesson-body p, .lesson-body li { orphans: 3; widows: 3; }
.heading-anchor, .code-copy, .solution > summary { display: none !important; }
.questions__grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 9px; }
.qcard { padding: 10px 11px 3px; break-inside: avoid; }
.qcard__title { font-size: 0.9em; }
.qcard__body { font-size: 0.78em; line-height: 1.45; }
.questions, .answers, .lesson-body ol.takeaways > li, .callout--trap { break-inside: avoid; }
/* a figure never leaves its caption or its "Look at" paragraph */
.dk-figure { break-inside: avoid; }
.dk-figure .dk-scroll { overflow: visible !important; }
.dk-figure .dk-svg { max-width: min(100%, calc(var(--dk-w, 520) / 13.5 * var(--rs))) !important; height: auto; }
/* boxes: short ones stay whole (the script marks them .keep); long ones may break, but never right after the title */
.keep { break-inside: avoid; }
.callout { margin: 1.7em 0 1.3em; }
.callout__tab { white-space: normal; overflow: visible; }
.callout__body > :first-child { break-before: avoid; }
.callout__body > p:first-child { orphans: 4; }
/* code: the header bar stays with the code; a line never splits; long blocks may continue on the next page */
.code-block { overflow: visible; break-inside: auto; }
.code-block__bar { break-after: avoid; min-height: 26px; }
.code-block__lang { font-size: 9.5px; } .code-block__title { font-size: 10px; white-space: normal; overflow: visible; overflow-wrap: anywhere; }
.code-block pre.shiki { padding: 9px 12px; }
.code-block pre.shiki .line { break-inside: avoid; }
.code-block pre.shiki .line:nth-child(-n+3) { break-after: avoid; }
/* tables: the header row repeats on each page and never stands alone; wide tables wrap inside their cells */
.lesson-body .table-wrap { overflow: visible !important; }
.lesson-body table { table-layout: auto; width: 100%; font-size: 0.86em; }
.lesson-body thead { display: table-header-group; break-after: avoid; }
.lesson-body tr { break-inside: avoid; }
.lesson-body tbody tr:first-child { break-before: avoid; }
.lesson-body th, .lesson-body td { padding: 0.35em 0.55em; overflow-wrap: break-word; }

.lesson-body td code.wrap { font-size: 0.82em; }
.lesson-body td code, .lesson-body th code { display: inline !important; }
/* 'anywhere' (unlike break-word) lets a table column shrink below its longest code span, so a wide table wraps instead of running off the page */
.lesson-body :not(pre) > code, .lesson-body :not(pre) > code.wrap { overflow-wrap: anywhere !important; }
/* links stay clickable; in Suggested reading the address is printed as well */
.lesson-body ul.reading a.ext::after { content: " (" attr(href) ")"; font-family: var(--mono); font-size: 0.78em; color: var(--muted); overflow-wrap: anywhere; word-break: break-all; margin-left: 0; display: inline; }
.lesson-body ul.reading li { break-inside: avoid; }

/* ---- your turn: the question in place, the solution at the end (or inline) */
.solution { border-top: 1px dashed var(--c-border); }
.solution__body { animation: none; }
.psol-ref { margin: 0 !important; padding: 0.45em 0 0.7em; font-family: var(--sans); font-size: 0.8em; font-weight: 650; }
.psol-ref a { color: var(--c); text-decoration: none; }
.psol-ref .pg { font-variant-numeric: tabular-nums; }
.psol-inline__label { margin: 0.6em 0 0.3em !important; font-family: var(--sans); font-size: 0.8em; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--c); }
.parked a:not([href]) { color: inherit; text-decoration: none; }
.is-format3 .lesson-body > p:first-child { font-size: 1.08em; }
.psection { break-before: page; }
.psection__title { margin: 0 0 4px; font-family: var(--sans); font-size: 22px; font-weight: 650; color: var(--head); }
.psection__lead { margin: 0 0 16px; font-size: 12px; color: var(--muted); }
.psol { margin: 0 0 14px; padding: 0 0 2px; border-top: 1px solid var(--border); }
.psol__head { margin: 10px 0 6px; font-family: var(--sans); font-size: 13px; font-weight: 700; color: var(--bx-turn); break-after: avoid; }
.psol__head .psol__title { color: var(--text); font-weight: 650; }
.psol__head a { color: var(--muted); font-weight: 500; text-decoration: none; font-size: 0.86em; }
.psol .lesson-body { font-size: calc(var(--rs) * 0.94); }

/* ---- quiz and its answer key */
.pq { margin: 0 0 16px; break-inside: avoid; }
.pq__text { margin: 0 0 6px; font-size: 14.5px; line-height: 1.45; color: var(--text); }
.pq__n { color: var(--accent); font-weight: 700; font-variant-numeric: tabular-nums; margin-right: 4px; }
.pq__opts { margin: 0; padding: 0; list-style: none; }
.pq__opts li { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 6px; margin: 4px 0; padding: 6px 9px; border: 1px solid var(--border); border-radius: 6px; font-size: 13.5px; line-height: 1.45; break-inside: avoid; }
.pq__letter { font-weight: 700; color: var(--muted); }
.pq code, .pkey code { font-family: var(--mono); font-size: 0.86em; padding: 0.06em 0.34em; border-radius: 4px; background: var(--inline-code-bg); overflow-wrap: anywhere; }
.pkey .pq__opts li { grid-template-columns: 22px 18px minmax(0, 1fr); }
.pkey__mark { font-weight: 700; }
.pkey li.is-correct { border-color: var(--success); }
.pkey li.is-correct .pkey__mark { color: var(--success); }
.pkey li.is-wrong .pkey__mark { color: var(--danger); }
.pkey__why { display: block; margin-top: 3px; font-size: 0.92em; color: var(--text-2); }
.pkey__q { margin: 0 0 6px; font-size: 13px; line-height: 1.45; color: var(--text-2); break-after: avoid; }

/* ---- book: cover and contents */
.pcover { height: ${PRINT_PAGE.contentHeightPx - 4}px; display: flex; flex-direction: column; justify-content: center; break-after: page; }
.pcover__eyebrow { margin: 0 0 14px; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.pcover__title { margin: 0; font-size: 56px; line-height: 1.02; font-weight: 800; letter-spacing: -0.03em; color: var(--text); }
.pcover__title span { color: var(--accent); display: block; }
.pcover__rule { width: 120px; height: 4px; margin: 26px 0 22px; border-radius: 2px; background: var(--accent-rule); }
.pcover__sub { margin: 0 0 8px; font-size: 16px; line-height: 1.5; color: var(--text-2); max-width: 30em; }
.pcover__meta { margin: 18px 0 0; font-size: 11.5px; color: var(--muted); }
.ptoc { break-after: page; }
.ptoc__title { margin: 0 0 14px; font-size: 26px; font-weight: 650; color: var(--text); }
.ptoc__phase { margin: 16px 0 5px; font-size: 13px; font-weight: 700; color: var(--head); break-after: avoid; }
.ptoc__phase span { color: var(--muted); font-weight: 600; margin-right: 6px; }
.ptoc ol { margin: 0; padding: 0; list-style: none; }
.ptoc li { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 6px; align-items: baseline; padding: 3px 0; border-bottom: 1px dotted var(--border); font-size: 12.5px; break-inside: avoid; }
.ptoc li a { color: var(--text); text-decoration: none; }
.ptoc__no { color: var(--accent); font-weight: 700; font-variant-numeric: tabular-nums; }
.ptoc__pg { color: var(--muted); font-variant-numeric: tabular-nums; min-width: 2.4em; text-align: right; }
${theme === 'dark' ? '' : ''}`;
}

/** Runs in the print page: solutions to the end, unique ids, keep-together marks, page-number hooks, overflow report. */
const CLIENT = String.raw`
(function () {
  var MODE = document.documentElement.dataset.solutions || 'end';
  var PAGE_H = ${PRINT_PAGE.contentHeightPx};
  document.querySelectorAll('.plesson').forEach(function (art) {
    var id = art.dataset.lesson, pre = 'L' + id + '-';
    // ids are only unique inside one lesson: prefix them so a whole book can link correctly
    art.querySelectorAll('.lesson-body [id]').forEach(function (e) { if (!e.closest('svg')) e.id = pre + e.id; });
    art.querySelectorAll('.lesson-body a[href^="#"]').forEach(function (a) { var t = a.getAttribute('href').slice(1); if (t && !a.closest('svg')) a.setAttribute('href', '#' + pre + t); });
    var sols = art.querySelector('.psolutions'), list = sols && sols.querySelector('.psolutions__list'), n = 0;
    art.querySelectorAll('.callout--yourturn').forEach(function (box) {
      var det = box.querySelector(':scope > details.solution'); if (!det) return;
      var body = det.querySelector('.solution__body');
      var kind = (box.querySelector('.callout__kind') || {}).textContent || 'Your turn';
      var title = (box.querySelector('.callout__title') || {}).textContent || '';
      n++;
      var qid = pre + 'yt' + n, sid = pre + 'sol' + n;
      box.id = qid;
      if (MODE === 'none') { det.remove(); return; }
      if (MODE === 'inline') {
        det.open = true;
        var lab = document.createElement('p'); lab.className = 'psol-inline__label'; lab.textContent = 'Solution';
        body.insertBefore(lab, body.firstChild);
        return;
      }
      var ref = document.createElement('p'); ref.className = 'psol-ref';
      ref.innerHTML = '<a href="#' + sid + '">Solution on page <span class="pg" data-page-of="' + sid + '">–</span> →</a>';
      det.replaceWith(ref);
      var item = document.createElement('div'); item.className = 'psol'; item.id = sid;
      item.innerHTML = '<p class="psol__head">' + kind.replace('Your turn', 'Solution') + ' <span class="psol__title"></span> <a href="#' + qid + '">(question on page <span class="pg" data-page-of="' + qid + '">–</span>)</a></p><div class="lesson-body"></div>';
      item.querySelector('.psol__title').textContent = title ? '· ' + title : '';
      var dest = item.querySelector('.lesson-body');
      while (body.firstChild) dest.appendChild(body.firstChild);
      list.appendChild(item);
    });
    if (sols && (MODE !== 'end' || !n)) sols.remove();
  });
  // links to other lessons (the "Parked for later" list): inside a book they jump to that lesson, in a single lesson they are plain text
  document.querySelectorAll('a[data-lesson]').forEach(function (a) {
    var t = document.getElementById('lesson-' + a.getAttribute('data-lesson'));
    if (t) a.setAttribute('href', '#lesson-' + a.getAttribute('data-lesson')); else a.removeAttribute('href');
  });
  // a paragraph that introduces what follows ("Six of our runs:") stays with it
  document.querySelectorAll('.lesson-body p').forEach(function (p) { if (/:\s*$/.test(p.textContent || '') && p.nextElementSibling) p.style.breakAfter = 'avoid'; });
  // blocks that fit comfortably on a page are kept whole; taller ones may continue on the next page
  function markKeep() {
    document.querySelectorAll('.callout, .code-block, .table-wrap, .psol, .pkey .pq').forEach(function (e) {
      e.classList.toggle('keep', e.getBoundingClientRect().height <= PAGE_H * 0.6);
    });
  }
  markKeep();
  /** Fill "page N" references: { elementId: pageNumber }. */
  window.__setPages = function (map) {
    document.querySelectorAll('[data-page-of]').forEach(function (e) { var p = map[e.getAttribute('data-page-of')]; if (p) e.textContent = String(p); });
  };
  window.__pageTargets = function () { return Array.prototype.map.call(document.querySelectorAll('[data-page-of]'), function (e) { return e.getAttribute('data-page-of'); }); };
  /** Anything wider than the text block (what would be cut off at the right margin on paper). */
  window.__overflow = function () {
    var out = [], w = document.body.getBoundingClientRect().right;
    document.querySelectorAll('.plesson *, .pfront *').forEach(function (e) {
      if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') return;
      var r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
      var cs = getComputedStyle(e);
      var pr = e.parentElement && e.parentElement.getBoundingClientRect();
      if (r.right > w + 1 && pr && pr.right > w + 1 && !e.parentElement.matches('.plesson, .lesson-body, body')) return; // the outermost offender is enough
      if (r.right > w + 1) out.push((e.closest('.plesson') ? 'lesson ' + e.closest('.plesson').dataset.lesson + ': ' : '') + e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ')[0] + ' ends ' + Math.round(r.right - w) + 'px past the text block: ' + (e.textContent || '').trim().slice(0, 50));
      else if (cs.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) out.push('clipped ' + e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' (' + (e.scrollWidth - e.clientWidth) + 'px hidden): ' + (e.textContent || '').trim().slice(0, 50));
    });
    document.querySelectorAll('svg.dk-svg').forEach(function (svg) {
      var box = svg.getBoundingClientRect();
      svg.querySelectorAll('text').forEach(function (t) { var r = t.getBoundingClientRect(); if (r.width && (r.right > box.right + 1.5 || r.left < box.left - 1.5)) out.push('figure text outside its figure: ' + t.textContent.trim().slice(0, 40)); });
    });
    return out.filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 40);
  };
  window.__printReady = true;
})();
`;

interface PrintLesson { meta: LessonMeta; format: number; title: string; minutes?: number; concepts: Array<{ name: string; url: string }>; html: string; quizHtml: string; keyHtml: string }

function loadPrintLesson(meta: LessonMeta): PrintLesson | undefined {
  if (!lessonAvailable(meta)) return undefined;
  const l = getLesson(meta.id);
  if (!l) return undefined;
  const quiz = readQuiz(meta);
  const letter = (i: number) => String.fromCharCode(65 + i);
  const quizHtml = quiz.map((q, qi) => `<div class="pq"><p class="pq__text"><span class="pq__n">${qi + 1}.</span>${renderInline(q.question)}</p><ol class="pq__opts">${q.options.map((o, oi) => `<li><span class="pq__letter">${letter(oi)}</span><span>${renderInline(o.text)}</span></li>`).join('')}</ol></div>`).join('\n');
  const keyHtml = quiz.map((q, qi) => `<div class="pq"><p class="pkey__q"><span class="pq__n">${qi + 1}.</span>${renderInline(q.question)}</p><ol class="pq__opts">${q.options.map((o, oi) => `<li class="${o.correct ? 'is-correct' : 'is-wrong'}"><span class="pq__letter">${letter(oi)}</span><span class="pkey__mark">${o.correct ? '✔' : '✘'}</span><span>${renderInline(o.text)}<span class="pkey__why">${renderInline(o.explanation ?? '')}</span></span></li>`).join('')}</ol></div>`).join('\n');
  return { meta, format: l.format, title: l.title, minutes: l.minutes, concepts: l.concepts, html: l.html, quizHtml: quiz.length ? quizHtml : '', keyHtml: quiz.length ? keyHtml : '' };
}

function lessonArticle(l: PrintLesson, opts: PrintOptions, first: boolean): string {
  const docs = l.concepts.length ? `<ul class="phead__docs">${l.concepts.map((c) => `<li><a href="${escapeHtml(c.url)}">${escapeHtml(c.name)} ↗</a></li>`).join('')}</ul>` : '';
  const order = orderedLessons().length;
  return `<article class="plesson${first ? ' is-first' : ''}" data-lesson="${l.meta.id}" id="lesson-${l.meta.id}">
<header class="phead">
  <p class="phead__eyebrow">Lesson ${l.meta.id} · Phase ${l.meta.phase} · ${escapeHtml(l.meta.phaseTitle)}</p>
  <p class="phead__no" aria-hidden="true">${l.meta.id}</p>
  <h1 class="phead__title">${escapeHtml(l.title)}</h1>
  <div class="phead__rule"></div>
  <p class="phead__meta">Step ${l.meta.index + 1} of ${order} in reading order${l.minutes ? ` · about ${l.minutes} minutes` : ''}</p>
  ${docs}
</header>
<div class="${l.format === 3 ? 'is-format3' : ''}"><div class="lesson-body">${l.html}</div></div>
${opts.solutions === 'end' ? `<section class="psection psolutions"><h2 class="psection__title">Solutions · lesson ${l.meta.id}</h2><p class="psection__lead">Worked solutions to this lesson's Your turn exercises. Try each one before reading on.</p><div class="psolutions__list"></div></section>` : ''}
${l.quizHtml ? `<section class="psection pquiz"><h2 class="psection__title" id="quiz-${l.meta.id}">Check your understanding · lesson ${l.meta.id}</h2><p class="psection__lead">Pick one answer for each question, then turn the page for the answer key.</p>${l.quizHtml}</section>
<section class="psection pkey"><h2 class="psection__title" id="key-${l.meta.id}">Answer key · lesson ${l.meta.id}</h2><p class="psection__lead">Why each option is right or wrong.</p>${l.keyHtml}</section>` : ''}
</article>`;
}

function documentHtml(title: string, opts: PrintOptions, lessons: PrintLesson[], body: string, bookTitle?: string): string {
  return `<!doctype html>
<html lang="en" data-theme="${opts.theme}" data-print data-solutions="${opts.solutions}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${appCss()}</style>
<style>${pageCss(opts.theme, lessons.map((l) => ({ id: l.meta.id, title: l.title })), bookTitle)}
${printCss(opts.theme)}</style>
</head>
<body>
${body}
<script>${CLIENT}</script>
</body>
</html>`;
}

export function parsePrintOptions(q: Record<string, unknown>): PrintOptions {
  return { theme: q['theme'] === 'dark' ? 'dark' : 'light', solutions: q['solutions'] === 'inline' || q['solutions'] === 'none' ? (q['solutions'] as PrintSolutions) : 'end' };
}

export function printLessonHtml(rawId: string, opts: PrintOptions): string | undefined {
  const meta = lessonMeta(rawId);
  const l = meta && loadPrintLesson(meta);
  if (!l) return undefined;
  return documentHtml(`Lesson ${l.meta.id} — ${l.title}`, opts, [l], lessonArticle(l, opts, true), curriculum().title);
}

export function printBookHtml(opts: PrintOptions, info: { date?: string; commit?: string } = {}): string {
  const cur = curriculum();
  const lessons = orderedLessons().map(loadPrintLesson).filter((l): l is PrintLesson => !!l);
  const [name, ...rest] = cur.title.split(' — ');
  const cover = `<section class="pfront pcover"><p class="pcover__eyebrow">A project-based course</p><h1 class="pcover__title">${escapeHtml(name ?? cur.title)}<span>${escapeHtml(rest.join(' — ').replace(/^./, (c) => c.toUpperCase()))}</span></h1><div class="pcover__rule"></div><p class="pcover__sub">Angular, Spring Boot, Maven, Nx, OpenAPI and Express, learned by building one bank application from an empty folder to a packaged release.</p><p class="pcover__sub">${lessons.length} lessons in ${cur.phases.length} phases, in reading order.</p><p class="pcover__meta">${escapeHtml([info.date, info.commit ? `course commit ${info.commit}` : '', opts.theme === 'dark' ? 'dark (true black) edition' : 'light edition'].filter(Boolean).join(' · '))}</p></section>`;
  const toc = `<section class="pfront ptoc"><h2 class="ptoc__title">Contents</h2>${cur.phases.map((p) => {
    const ls = lessons.filter((l) => l.meta.phase === p.id);
    return ls.length ? `<p class="ptoc__phase"><span>Phase ${p.id}</span>${escapeHtml(p.title)}</p><ol>${ls.map((l) => `<li><span class="ptoc__no">${l.meta.id}</span><a href="#lesson-${l.meta.id}">${escapeHtml(l.title)}</a><span class="ptoc__pg" data-page-of="lesson-${l.meta.id}">–</span></li>`).join('')}</ol>` : '';
  }).join('')}</section>`;
  return documentHtml(cur.title, opts, lessons, cover + toc + lessons.map((l, i) => lessonArticle(l, opts, i === 0)).join('\n'), cur.title);
}

/** What a lesson's PDF depends on, for "regenerate only what changed". */
export function printInputs(): string[] {
  return [path.join(PATHS.root, 'course', 'ui', 'src', 'styles.css'), PATHS.diagramsCss, path.join(PATHS.root, 'course', 'server', 'src', 'print.ts'), path.join(PATHS.root, 'course', 'server', 'src', 'markdown.ts')].filter((f) => existsSync(f));
}
