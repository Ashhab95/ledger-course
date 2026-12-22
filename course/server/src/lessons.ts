import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { PATHS } from './config.js';
import { lessonHasTask, type LessonMeta, lessonAvailable, lessonMeta, neighbours, readJson } from './curriculum.js';
import { escapeHtml, renderInline, renderMarkdown, type TocEntry } from './markdown.js';
import { type LessonStatus, lessonProgress, readProgress } from './progress.js';

export interface QuizOption { text: string; correct?: boolean; explanation: string }
export interface QuizQuestion { id: string; question: string; options: QuizOption[]; multiple?: boolean }
export interface Hint { level: number; text: string }
export interface CheckDef { id: string; title: string; cwd?: string; cmd: string; timeoutSec?: number }

export interface LessonPayload {
  id: string;
  slug: string;
  title: string;
  phase: number;
  phaseTitle: string;
  index: number;
  available: boolean;
  placeholder?: string;
  minutes?: number;
  concepts: Array<{ name: string; url: string }>;
  files: string[];
  prereqs: string[];
  html: string;
  /** The "Your task" section (heading excluded) so the build drawer's Task tab can show it. */
  taskHtml?: string;
  toc: TocEntry[];
  diagrams: number;
  diagramErrors: string[];
  quiz: Array<{ id: string; question: string; questionHtml: string; options: Array<{ text: string; html: string }>; multiple: boolean }>;
  hintsCount: number;
  checks: Array<{ id: string; title: string }>;
  status: LessonStatus;
  hintsUsed: number;
  quizRecord?: { score: number; total: number };
  lastCheck?: { at: string; passed: number; total: number };
  /** The learner has revealed or applied the solution for this lesson. */
  revealed: boolean;
  /** The whole solution was applied and the checks have not passed since. */
  applied: boolean;
  prev?: { id: string; title: string };
  next?: { id: string; title: string };
  /** 3 = the "intuition first" format (no question cards / answers panel); 2 = the earlier formats. */
  format: number;
  /** False for a reading-only lesson (`task: none`): nothing to start, check against the answer key or reveal. */
  hasTask: boolean;
  /** Reading-only lesson that was marked as read. */
  read: boolean;
  /** The deferral ledger: things this lesson names without explaining, and the lesson that does. */
  deferred: Deferred[];
}

export interface Deferred { what: string; where: string; lesson?: string; title?: string; /** `where: "lookup"`: no lesson comes back to it; the reader looks it up when needed. */ lookup?: boolean }

/** Frontmatter `deferred: [{what, where: "lesson NN" | "lookup"}]`, with the target lesson resolved when `where` names one. */
export function readDeferred(data: Record<string, unknown>): Deferred[] {
  if (!Array.isArray(data['deferred'])) return [];
  const out: Deferred[] = [];
  for (const d of data['deferred'] as unknown[]) {
    if (typeof d !== 'object' || d === null) continue;
    const what = (d as Record<string, unknown>)['what'], where = (d as Record<string, unknown>)['where'];
    if (typeof what !== 'string' || !what.trim() || (typeof where !== 'string' && typeof where !== 'number')) continue;
    const lookup = /^look[ -]?up$/i.test(String(where).trim());
    const m = lookup ? null : /(\d{1,2})\s*$/.exec(String(where).trim());
    const target = m ? lessonMeta(m[1]!) : undefined;
    out.push({ what: what.trim(), where: String(where).trim(), lesson: target?.id, title: target?.title, ...(lookup ? { lookup } : {}) });
  }
  return out;
}

/** The "Parked for later" list a format-3 lesson ends with: what was named but not explained, and where it is picked up. */
export function parkedHtml(deferred: Deferred[]): string {
  if (!deferred.length) return '';
  const where = (d: Deferred) => d.lookup ? '<span class="parked__lookup">look it up when needed</span>'
    : d.lesson ? `<a href="/lesson/${d.lesson}" data-lesson="${d.lesson}">lesson ${d.lesson}</a>${d.title ? ` · ${escapeHtml(d.title)}` : ''}` : escapeHtml(d.where);
  const items = deferred.map((d) => `<li${d.lookup ? ' class="parked__item--lookup"' : ''}><span class="parked__what">${renderInline(d.what)}</span><span class="parked__where">${where(d)}</span></li>`).join('');
  // a lookup item is not a promise: say so, instead of "each one comes back"
  const lookups = deferred.filter((d) => d.lookup).length;
  const lead = lookups === 0 ? 'Named in this lesson and deliberately not explained yet. Each one comes back where it is needed.'
    : lookups === deferred.length ? 'Named in this lesson and deliberately not explained. These are details to ask for or look up when you need them; no lesson drills them.'
    : 'Named in this lesson and deliberately not explained yet. Most come back in the lesson shown; the ones marked “look it up when needed” are details to ask for or look up, and no lesson drills them.';
  return `<aside class="parked" aria-label="Parked for later"><p class="parked__title">Parked for later</p><p class="parked__lead">${lead}</p><ul class="parked__list">${items}</ul></aside>`;
}

function lessonFile(meta: LessonMeta, name: string): string {
  return path.join(meta.dir, name);
}

export function readQuiz(meta: LessonMeta): QuizQuestion[] {
  return readJson<QuizQuestion[]>(lessonFile(meta, 'quiz.json'), []);
}

export function readHints(meta: LessonMeta): Hint[] {
  const raw = readJson<Hint[] | { hints: Hint[] }>(lessonFile(meta, 'hints.json'), []);
  return Array.isArray(raw) ? raw : raw.hints ?? [];
}

export function readChecks(meta: LessonMeta): CheckDef[] {
  const raw = readJson<{ checks: CheckDef[] } | CheckDef[]>(lessonFile(meta, 'checks.json'), { checks: [] });
  return Array.isArray(raw) ? raw : raw.checks ?? [];
}

const PLACEHOLDER = (meta: LessonMeta) => `
<div class="lesson-placeholder">
  <p class="lesson-placeholder__eyebrow">Lesson ${meta.id}</p>
  <h2>${escape(meta.title)}</h2>
  <p>This lesson's content has not been written yet. The course content lives in
  <code>course/content/lessons/${escape(meta.slug)}/</code> and appears here automatically once
  <code>lesson.md</code>, <code>quiz.json</code>, <code>hints.json</code> and <code>checks.json</code> exist.</p>
  <p>You can still browse the curriculum, read other lessons, and come back later.</p>
</div>`;

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Pull one <h2>/<h3> section (by heading text) out of rendered lesson HTML, heading excluded. */
export function extractSection(html: string, heading: RegExp): string | undefined {
  const re = /<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g;
  const clean = (h: string) => h.replace(/<span class="sec-no">[^<]*<\/span>/, "").replace(/<a class="heading-anchor"[\s\S]*?<\/a>/, "").replace(/<[^>]+>/g, "").trim();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = clean(m[3]);
    if (!heading.test(text)) continue;
    const level = Number(m[1]);
    const from = m.index + m[0].length;
    const rest = html.slice(from);
    const next = new RegExp(`<h[1-${level}] |<section class="answers"`).exec(rest);
    const body = (next ? rest.slice(0, next.index) : rest).trim();
    return body || undefined;
  }
  return undefined;
}

export function getLesson(rawId: string): LessonPayload | undefined {
  const meta = lessonMeta(rawId);
  if (!meta) return undefined;
  const progress = readProgress();
  const lp = lessonProgress(progress, meta.id);
  const nb = neighbours(meta.id);
  const base: LessonPayload = {
    id: meta.id,
    slug: meta.slug,
    title: meta.title,
    phase: meta.phase,
    phaseTitle: meta.phaseTitle,
    index: meta.index,
    available: lessonAvailable(meta),
    concepts: [],
    files: [],
    prereqs: [],
    html: '',
    toc: [],
    diagrams: 0,
    diagramErrors: [],
    quiz: [],
    hintsCount: 0,
    checks: [],
    status: lp.status,
    hintsUsed: lp.hintsUsed ?? 0,
    quizRecord: lp.quiz ? { score: lp.quiz.score, total: lp.quiz.total } : undefined,
    lastCheck: lp.lastCheck,
    revealed: !!lp.revealedAt,
    applied: !!lp.appliedAt && lp.status !== 'passed',
    prev: nb.prev ? { id: nb.prev.id, title: nb.prev.title } : undefined,
    next: nb.next ? { id: nb.next.id, title: nb.next.title } : undefined,
    format: 2,
    hasTask: lessonHasTask(meta.id),
    read: !!lp.readAt,
    deferred: [],
  };
  if (!base.available) {
    return { ...base, placeholder: 'not-written', html: PLACEHOLDER(meta) };
  }
  const raw = readFileSync(lessonFile(meta, 'lesson.md'), 'utf8');
  const fm = matter(raw);
  const data = fm.data as Record<string, unknown>;
  const rendered = renderMarkdown(fm.content, { idPrefix: `l${meta.id}`, lessonNo: /^\d+$/.test(meta.id) ? Number(meta.id) : 0 });
  const quiz = readQuiz(meta);
  const deferred = readDeferred(data);
  return {
    ...base,
    title: typeof data['title'] === 'string' && data['title'] ? (data['title'] as string) : meta.title,
    minutes: typeof data['minutes'] === 'number' ? (data['minutes'] as number) : undefined,
    concepts: Array.isArray(data['concepts']) ? (data['concepts'] as Array<{ name: string; url: string }>) : [],
    files: Array.isArray(data['files']) ? (data['files'] as string[]) : [],
    prereqs: Array.isArray(data['prereqs']) ? (data['prereqs'] as string[]).map(String) : [],
    html: rendered.html + parkedHtml(deferred),
    format: data['format'] === 3 ? 3 : 2,
    deferred,
    taskHtml: extractSection(rendered.html, /^(your[- ]task|the task)\b/i),
    toc: rendered.toc,
    diagrams: rendered.diagrams,
    diagramErrors: rendered.diagramErrors,
    quiz: quiz.map((q) => ({ id: q.id, question: q.question, questionHtml: renderInline(q.question), multiple: !!q.multiple, options: q.options.map((o) => ({ text: o.text, html: renderInline(o.text) })) })),
    hintsCount: readHints(meta).length,
    checks: readChecks(meta).map((c) => ({ id: c.id, title: c.title })),
  };
}

/** The lesson's frontmatter `files` (raw entries), for the solution comparison. */
export function lessonFiles(rawId: string): string[] {
  const meta = lessonMeta(rawId);
  if (!meta || !lessonAvailable(meta)) return [];
  try {
    const data = matter(readFileSync(lessonFile(meta, 'lesson.md'), 'utf8')).data as Record<string, unknown>;
    return Array.isArray(data['files']) ? (data['files'] as unknown[]).map(String) : [];
  } catch { return []; }
}

export interface GradedQuestion {
  id: string;
  correctIndex: number;
  chosen: number | null;
  correct: boolean;
  options: Array<{ text: string; correct: boolean; explanation: string; explanationHtml: string }>;
}

export function gradeQuiz(meta: LessonMeta, answers: Record<string, number>): { score: number; total: number; results: GradedQuestion[] } {
  const quiz = readQuiz(meta);
  const results: GradedQuestion[] = quiz.map((q) => {
    const correctIndex = Math.max(0, q.options.findIndex((o) => o.correct));
    const chosenRaw = answers[q.id];
    const chosen = typeof chosenRaw === 'number' && chosenRaw >= 0 && chosenRaw < q.options.length ? chosenRaw : null;
    return {
      id: q.id,
      correctIndex,
      chosen,
      correct: chosen === correctIndex,
      options: q.options.map((o) => ({ text: o.text, correct: !!o.correct, explanation: o.explanation, explanationHtml: renderInline(o.explanation) })),
    };
  });
  return { score: results.filter((r) => r.correct).length, total: results.length, results };
}

export function getHint(meta: LessonMeta, level: number): { level: number; text: string; html: string; total: number } | undefined {
  const hints = readHints(meta).sort((a, b) => a.level - b.level);
  const h = hints.find((x) => x.level === level) ?? hints[level - 1];
  if (!h) return undefined;
  return { level, text: h.text, html: renderInline(h.text), total: hints.length };
}

/** Shape expected by scripts/check.mjs → runChecks({ lesson }). */
export function lessonForChecks(meta: LessonMeta): { id: string; slug: string; title: string; dir: string; checks: CheckDef[] } {
  return { id: meta.id, slug: meta.slug, title: meta.title, dir: meta.dir, checks: readChecks(meta) };
}

export function hasChecks(meta: LessonMeta): boolean {
  return existsSync(path.join(meta.dir, 'checks.json'));
}

export { PATHS };
