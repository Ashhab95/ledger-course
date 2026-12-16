import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { PATHS } from './config.js';

export type LessonStatus = 'not-started' | 'started' | 'passed';

export interface QuizRecord {
  score: number;
  total: number;
  answers: Record<string, number>;
  at: string;
}

export interface LessonProgress {
  status: LessonStatus;
  startedAt?: string;
  passedAt?: string;
  quiz?: QuizRecord;
  hintsUsed: number;
  lastCheck?: { at: string; passed: number; total: number };
  /** Set the first time the learner reveals (or applies) the solution: the lesson no longer counts as solved unaided. */
  revealedAt?: string;
  /** Set when the WHOLE solution was copied in (Apply solution / `npm run lesson -- apply NN`): the lesson is done, but not by the learner. */
  appliedAt?: string;
}

export interface Progress {
  currentLesson: string;
  lessons: Record<string, LessonProgress>;
  /** Set once the learner has opened the app at least once (routes first run to lesson 01). */
  firstRunDone?: boolean;
  updatedAt?: string;
}

const EMPTY: Progress = { currentLesson: '01', lessons: {} };

export function readProgress(): Progress {
  if (!existsSync(PATHS.progress)) return structuredClone(EMPTY);
  try {
    const p = JSON.parse(readFileSync(PATHS.progress, 'utf8')) as Progress;
    if (!p.lessons) p.lessons = {};
    if (!p.currentLesson) p.currentLesson = '01';
    return p;
  } catch {
    return structuredClone(EMPTY);
  }
}

export function writeProgress(p: Progress): Progress {
  mkdirSync(PATHS.state, { recursive: true });
  p.updatedAt = new Date().toISOString();
  const tmp = `${PATHS.progress}.tmp`;
  writeFileSync(tmp, JSON.stringify(p, null, 2));
  renameSync(tmp, PATHS.progress);
  return p;
}

export function lessonProgress(p: Progress, id: string): LessonProgress {
  return p.lessons[id] ?? { status: 'not-started', hintsUsed: 0 };
}

export function updateLesson(id: string, patch: Partial<LessonProgress> | ((cur: LessonProgress) => LessonProgress)): Progress {
  const p = readProgress();
  const cur = lessonProgress(p, id);
  p.lessons[id] = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch };
  return writeProgress(p);
}

export function setCurrent(id: string): Progress {
  const p = readProgress();
  p.currentLesson = id;
  p.firstRunDone = true;
  return writeProgress(p);
}

export function markStarted(id: string): Progress {
  return updateLesson(id, (cur) => ({ ...cur, status: cur.status === 'passed' ? 'passed' : 'started', startedAt: cur.startedAt ?? new Date().toISOString() }));
}

export function markPassed(id: string, passed: number, total: number): Progress {
  const now = new Date().toISOString();
  return updateLesson(id, (cur) => ({ ...cur, status: 'passed', startedAt: cur.startedAt ?? now, passedAt: cur.passedAt ?? now, lastCheck: { at: now, passed, total } }));
}

export function recordCheck(id: string, passed: number, total: number): Progress {
  const now = new Date().toISOString();
  return updateLesson(id, (cur) => ({ ...cur, status: cur.status === 'not-started' ? 'started' : cur.status, startedAt: cur.startedAt ?? now, lastCheck: { at: now, passed, total } }));
}

export function recordHint(id: string, level: number): Progress {
  return updateLesson(id, (cur) => ({ ...cur, hintsUsed: Math.max(cur.hintsUsed ?? 0, level) }));
}

export function recordQuiz(id: string, rec: QuizRecord): Progress {
  return updateLesson(id, (cur) => ({ ...cur, quiz: rec }));
}

export function recordApplied(id: string): Progress {
  const now = new Date().toISOString();
  return updateLesson(id, (cur) => ({ ...cur, status: cur.status === 'not-started' ? 'started' : cur.status, startedAt: cur.startedAt ?? now, revealedAt: cur.revealedAt ?? now, appliedAt: now }));
}

/** A lesson the learner can move on from: its checks passed, or its solution was applied. */
export function lessonDone(lp: LessonProgress): boolean {
  return lp.status === 'passed' || !!lp.appliedAt;
}

export function recordReveal(id: string): Progress {
  return updateLesson(id, (cur) => ({ ...cur, revealedAt: cur.revealedAt ?? new Date().toISOString() }));
}
