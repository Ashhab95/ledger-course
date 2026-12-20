import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { BoxesSpec } from '../../../../diagrams/src/index';
import type { NumericSetting, Range, Settings } from './settings.service';
import type { Highlight } from '../highlights/anchoring';

export type LessonStatus = 'not-started' | 'started' | 'passed';

export interface CurriculumLesson { id: string; title: string; slug: string; status: LessonStatus; revealed?: boolean; applied?: boolean; available: boolean; hasChecks?: boolean; quiz?: { score: number; total: number } }
export interface CurriculumPhase { id: number; slug: string; title: string; lessons: CurriculumLesson[] }
export interface Curriculum { title: string; phases: CurriculumPhase[]; currentLesson: string; firstRunDone: boolean; sample: boolean }

export interface PhaseProgress extends CurriculumPhase { passed: number; applied: number; total: number; percent: number; percentDone: number }
export interface ProgressSummary {
  title: string; total: number; passed: number; applied: number; started: number; unaided: number; revealed: number; percent: number; percentDone: number;
  currentLesson: string; currentTitle: string; firstRunDone: boolean; phases: PhaseProgress[]; map: BoxesSpec; updatedAt?: string;
}

export interface TocEntry { id: string; text: string; depth: number }
export interface QuizQuestion { id: string; question: string; questionHtml?: string; options: Array<{ text: string; html?: string }>; multiple: boolean }
export interface Lesson {
  id: string; slug: string; title: string; phase: number; phaseTitle: string; index: number;
  available: boolean; placeholder?: string; minutes?: number;
  concepts: Array<{ name: string; url: string }>; files: string[]; prereqs: string[];
  html: string; taskHtml?: string; toc: TocEntry[]; diagrams: number; diagramErrors: string[];
  quiz: QuizQuestion[]; hintsCount: number; checks: Array<{ id: string; title: string }>;
  status: LessonStatus; hintsUsed: number; quizRecord?: { score: number; total: number };
  lastCheck?: { at: string; passed: number; total: number }; revealed: boolean; applied: boolean;
  prev?: { id: string; title: string }; next?: { id: string; title: string };
  practicePresent: boolean; referencePresent: boolean;
  /** 3 = the intuition-first format (lead paragraph + map; no question cards). */
  format: number;
  /** False for a reading-only lesson: nothing to start, check or reveal; it is done when marked as read. */
  hasTask: boolean;
  read: boolean;
  deferred: Array<{ what: string; where: string; lesson?: string; title?: string }>;
}

export interface GradedQuestion { id: string; correctIndex: number; chosen: number | null; correct: boolean; options: Array<{ text: string; correct: boolean; explanation: string; explanationHtml?: string }> }
export interface QuizResult { score: number; total: number; results: GradedQuestion[] }
export interface Hint { level: number; text: string; html?: string; total: number }

export interface DiffLine { kind: 'add' | 'del' | 'ctx' | 'meta'; oldNo: number | null; newNo: number | null; text: string; html: string; ind?: number }
export interface DiffHunk { header: string; lines: DiffLine[] }
export interface DiffFile { oldPath: string; newPath: string; status: 'added' | 'deleted' | 'modified' | 'renamed'; binary: boolean; additions: number; deletions: number; lang: string; hunks: DiffHunk[] }
export interface DiffResponse { lesson: string; raw: string; files: DiffFile[]; from?: string; to?: string; sample?: boolean }

export type Verdict = 'matches' | 'differs' | 'missing' | 'extra' | 'should-not-exist';
export interface FileVerdict { path: string; verdict: Verdict; detail?: string; change: 'A' | 'M' | 'D' | 'listed' | 'yours' }
export interface CompareResult {
  lesson: string; files: FileVerdict[]; counts: Record<Verdict, number>;
  checks: { known: boolean; passed: number; total: number; allPass: boolean };
  outcome: 'passes' | 'alternative' | 'not-yet' | 'unknown'; summary: string; labels: Record<string, string>; note?: string; revealed: boolean;
}
export interface RevealFile extends FileVerdict { label: string; binary: boolean; yours?: string; solution?: string; diff?: DiffFile }
export interface RevealResult extends CompareResult { reveal: RevealFile[]; keyNote?: string }
export interface SettingsResponse { settings: Settings; defaults: Settings; ranges: Record<NumericSetting, Range> }

export interface StartResult { lesson: string; added: string[]; patched: string[]; overwritten: string[]; checkFiles?: string[]; deleted: string[]; alreadyStarted: boolean; commit?: string; sample?: boolean; needsInstall?: boolean }
export interface IdeStatus { enabled: boolean; installed: boolean; running: boolean; ready: boolean; url: string; folder: string; pid?: number; restarts: number; lastError?: string; openMethod: 'cli' | 'url' | 'none'; embedUrl: string }
export interface SetupStatus { state: 'idle' | 'preparing' | 'ready' | 'missing-reference' | 'error'; step: string; log: string[]; error?: string; referencePresent: boolean; practicePresent: boolean }
export interface ApiError { error: string; message: string; detail?: string }

export interface CheckResult { id: string; title: string; status: 'pass' | 'fail' | 'timeout'; exitCode: number | null; durationMs: number; output: string }
export type CheckEvent =
  | { type: 'note'; repoDir: string; total: number; checks: Array<{ id: string; title: string }> }
  | { type: 'start'; id: string; title: string }
  | ({ type: 'result' } & CheckResult)
  | { type: 'done'; lesson: string; passed: number; failed: number; total: number; results: CheckResult[] }
  | { type: 'error'; message: string };

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  curriculum() { return firstValueFrom(this.http.get<Curriculum>('/api/curriculum')); }
  progress() { return firstValueFrom(this.http.get<ProgressSummary>('/api/progress')); }
  /** Tools open pages with ?theme=…; those views must not move the learner's "current lesson" (track=0). */
  lesson(id: string) { return firstValueFrom(this.http.get<Lesson>(`/api/lessons/${encodeURIComponent(id)}${/[?&]theme=/.test(window.location.search) ? '?track=0' : ''}`)); }
  startLesson(id: string) { return firstValueFrom(this.http.post<StartResult>(`/api/lessons/${id}/start`, {})); }
  hint(id: string, level: number) { return firstValueFrom(this.http.get<Hint>(`/api/lessons/${id}/hints/${level}`)); }
  diff(id: string) { return firstValueFrom(this.http.get<DiffResponse>(`/api/lessons/${id}/diff`)); }
  applySolution(id: string) { return firstValueFrom(this.http.post<{ lesson: string; files: string[]; deleted: string[]; commit?: string; needsInstall?: boolean }>(`/api/lessons/${id}/solution/apply`, { confirm: true })); }
  reset(id: string) { return firstValueFrom(this.http.post<{ lesson: string; head: string }>(`/api/lessons/${id}/reset`, { confirm: true })); }
  quiz(id: string, answers: Record<string, number>) { return firstValueFrom(this.http.post<QuizResult>(`/api/quiz/${id}`, { answers })); }
  compare(id: string) { return firstValueFrom(this.http.get<CompareResult>(`/api/lessons/${id}/compare`)); }
  reveal(id: string, confirm: boolean) { return firstValueFrom(this.http.post<RevealResult>(`/api/lessons/${id}/reveal`, { confirm })); }
  applySolutionFile(id: string, path: string) { return firstValueFrom(this.http.post<{ lesson: string; path: string; action: 'written' | 'deleted'; needsInstall?: boolean }>(`/api/lessons/${id}/solution/apply-file`, { confirm: true, path })); }
  highlights(id: string) { return firstValueFrom(this.http.get<{ lesson: string; highlights: Highlight[] }>(`/api/lessons/${id}/highlights`)); }
  saveHighlights(id: string, highlights: Highlight[]) { return firstValueFrom(this.http.put<{ lesson: string; highlights: Highlight[] }>(`/api/lessons/${id}/highlights`, { highlights })); }
  clearHighlights(id: string) { return firstValueFrom(this.http.delete<{ lesson: string }>(`/api/lessons/${id}/highlights?confirm=true`)); }
  highlightSummary() { return firstValueFrom(this.http.get<{ lessons: Array<{ lesson: string; count: number; notes: number }> }>('/api/highlights')); }
  markRead(id: string) { return firstValueFrom(this.http.post<{ lesson: string; read: boolean }>(`/api/lessons/${id}/read`, {})); }
  settings() { return firstValueFrom(this.http.get<SettingsResponse>('/api/settings')); }
  settingsSave(s: Settings) { return firstValueFrom(this.http.put<SettingsResponse>('/api/settings', s)); }
  settingsReset() { return firstValueFrom(this.http.post<SettingsResponse>('/api/settings/reset', {})); }
  ideStatus() { return firstValueFrom(this.http.get<IdeStatus>('/api/ide/status')); }
  ideStart() { return firstValueFrom(this.http.post<IdeStatus>('/api/ide/start', {})); }
  ideOpen(path: string, line?: number) { return firstValueFrom(this.http.post<{ ok: boolean; method: 'cli' | 'url'; url: string; exists: boolean; message?: string }>('/api/ide/open', { path, line })); }
  ideTheme(theme: 'dark' | 'light') { return firstValueFrom(this.http.post<{ ok: boolean }>('/api/ide/theme', { theme })); }
  ideOpenDesktop() { return firstValueFrom(this.http.post<{ ok: boolean; message?: string }>('/api/ide/open-desktop', {})); }
  setupStatus() { return firstValueFrom(this.http.get<SetupStatus>('/api/setup/status')); }
  setupPrepare() { return firstValueFrom(this.http.post<SetupStatus>('/api/setup/prepare', {})); }

  /** Streams check events over SSE; returns a function that aborts the stream. */
  streamChecks(id: string, onEvent: (e: CheckEvent) => void, onClose: () => void): () => void {
    const es = new EventSource(`/api/lessons/${id}/check`);
    const handle = (type: CheckEvent['type']) => (ev: MessageEvent) => {
      try { onEvent({ ...(JSON.parse(ev.data) as object), type } as CheckEvent); } catch { /* ignore malformed */ }
      if (type === 'done') { es.close(); onClose(); }
    };
    for (const t of ['note', 'start', 'result', 'done', 'error'] as const) es.addEventListener(t, handle(t));
    es.onerror = () => { es.close(); onClose(); };
    return () => { es.close(); };
  }
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'error' in e) {
    const body = (e as { error: unknown }).error;
    if (body && typeof body === 'object' && 'message' in body) {
      const b = body as ApiError;
      return b.detail ? `${b.message}\n${b.detail}` : b.message;
    }
  }
  if (e instanceof Error) return e.message;
  return String(e);
}
