import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS, SAMPLE_ID } from './config.js';

export interface CurriculumPhase { id: number; slug: string; title: string; lessons: string[] }
export interface Curriculum {
  title: string;
  phases: CurriculumPhase[];
  lessons: Record<string, { slug: string; title: string }>;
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

let cache: { mtime: number; data: Curriculum } | undefined;

export function loadCurriculum(): Curriculum {
  const raw = readFileSync(PATHS.curriculum, 'utf8');
  const data = JSON.parse(raw) as Curriculum;
  cache = { mtime: Date.now(), data };
  return data;
}

export function curriculum(): Curriculum {
  return cache?.data ?? loadCurriculum();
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
