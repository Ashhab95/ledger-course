import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { PATHS, SAMPLE_ID } from './config.js';

export interface CurriculumPhase { id: number; slug: string; title: string; lessons: string[] }
export interface Curriculum {
  title: string;
  phases: CurriculumPhase[];
  /** `code: false` (or `task: "none"`) marks a reading-only lesson (no start/solution tags, nothing to build). The lesson's own frontmatter may say the same. */
  lessons: Record<string, { slug: string; title: string; task?: string; code?: boolean }>;
}

export interface LessonMeta {
  id: string;
  slug: string;
  title: string;
  phase: number;
  phaseTitle: string;
  /** 0-based position in the ordered lesson list (-1 for the sample). */
  index: number;
  dir: string;
}

let cache: { mtimeMs: number; size: number; data: Curriculum } | undefined;

export function loadCurriculum(): Curriculum {
  const st = statSync(PATHS.curriculum);
  const raw = readFileSync(PATHS.curriculum, 'utf8');
  const data = JSON.parse(raw) as Curriculum;
  cache = { mtimeMs: st.mtimeMs, size: st.size, data };
  return data;
}

/** curriculum.json is the source of truth and may change while the server runs: re-read whenever its mtime/size changes. */
export function curriculum(): Curriculum {
  try {
    const st = statSync(PATHS.curriculum);
    if (cache && cache.mtimeMs === st.mtimeMs && cache.size === st.size) return cache.data;
  } catch {
    if (cache) return cache.data;
  }
  return loadCurriculum();
}

export function normalizeId(id: string): string {
  if (id === SAMPLE_ID || id === '_sample') return SAMPLE_ID;
  return /^\d{1,2}$/.test(id) ? id.padStart(2, '0') : id;
}

export function orderedLessons(): LessonMeta[] {
  const cur = curriculum();
  const out: LessonMeta[] = [];
  for (const phase of cur.phases) {
    for (const id of phase.lessons) {
      const meta = cur.lessons[id];
      if (!meta) continue;
      out.push({ id, slug: meta.slug, title: meta.title, phase: phase.id, phaseTitle: phase.title, index: out.length, dir: path.join(PATHS.lessons, meta.slug) });
    }
  }
  return out;
}

export function lessonMeta(rawId: string): LessonMeta | undefined {
  const id = normalizeId(rawId);
  if (id === SAMPLE_ID) {
    return { id: SAMPLE_ID, slug: '_sample', title: 'Sample lesson (development only)', phase: 0, phaseTitle: 'Development sample', index: -1, dir: PATHS.sample };
  }
  return orderedLessons().find((l) => l.id === id);
}

export function lessonAvailable(meta: LessonMeta): boolean {
  return existsSync(path.join(meta.dir, 'lesson.md'));
}

/** Lesson order is the flattened phase order of curriculum.json (the numbers follow it since the 2026-12-22 renumbering). */
export function previousInOrder(id: string): LessonMeta | undefined {
  const all = orderedLessons();
  const i = all.findIndex((l) => l.id === normalizeId(id));
  return i > 0 ? all[i - 1] : undefined;
}

const taskCache = new Map<string, { key: string; hasTask: boolean }>();
/**
 * False for a reading-only lesson ("the map"): `task: none` in its frontmatter, or `"code": false` / `"task": "none"` on its
 * curriculum entry. Such a lesson has no lesson-NN-start / lesson-NN-solution tags, nothing to check against and nothing to reveal.
 */
export function lessonHasTask(rawId: string): boolean {
  const id = normalizeId(rawId);
  if (id === SAMPLE_ID) return true;
  const cur = curriculum();
  const entry = cur.lessons[id];
  if (!entry) return true;
  if (entry.task === 'none' || entry.code === false) return false;
  const file = path.join(PATHS.lessons, entry.slug, 'lesson.md');
  try {
    const st = statSync(file);
    const key = `${st.mtimeMs}:${st.size}`;
    const hit = taskCache.get(id);
    if (hit?.key === key) return hit.hasTask;
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
    const hasTask = !(fm && /^task:\s*["']?none["']?\s*$/m.test(fm[1] ?? ''));
    taskCache.set(id, { key, hasTask });
    return hasTask;
  } catch { return true; }
}

/** The first lesson in reading order (where a new learner starts). */
export function firstLessonId(): string {
  try { return orderedLessons()[0]?.id ?? '01'; } catch { return '01'; }
}

export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** Base ref for the "start lesson" delta: `lesson-<prevInOrder>-solution`, or the empty tree for the first lesson. */
export function startBaseRef(id: string): string {
  // reading-only lessons have no tags: the base is the nearest earlier lesson that has a task
  const all = orderedLessons();
  let i = all.findIndex((l) => l.id === normalizeId(id)) - 1;
  while (i >= 0 && !lessonHasTask(all[i]!.id)) i--;
  return i >= 0 ? `lesson-${all[i]!.id}-solution` : EMPTY_TREE;
}

export function neighbours(id: string): { prev?: LessonMeta; next?: LessonMeta } {
  const all = orderedLessons();
  const i = all.findIndex((l) => l.id === normalizeId(id));
  if (i < 0) return {};
  return { prev: all[i - 1], next: all[i + 1] };
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}
