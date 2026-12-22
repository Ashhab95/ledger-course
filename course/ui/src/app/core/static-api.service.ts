import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ApiService, type Curriculum, type GradedQuestion, type Hint, type IdeStatus, type Lesson, type ProgressSummary,
  type QuizResult, type SettingsResponse, type SetupStatus,
} from './api.service';
import type { Settings } from './settings.service';
import type { Highlight } from '../highlights/anchoring';

/** What the reader has done, kept in this browser only: there is no server behind the read-only edition. */
interface LocalState { read: Record<string, boolean>; quiz: Record<string, { score: number; total: number }> }
type QuizKey = Array<Pick<GradedQuestion, 'id' | 'correctIndex' | 'options'>>;

const STATE_KEY = 'ledger-course.static.state';
const SETTINGS_KEY = 'ledger-course.settings';
const highlightsKey = (id: string) => `ledger-course.static.highlights.${id}`;

function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function save(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window or full storage: the page still works */ }
}
function unavailable(what: string): Promise<never> {
  return Promise.reject({ error: { error: 'read-only', message: `${what} needs the full course running on your machine. This is the read-only edition.` } });
}

/**
 * The ApiService of the read-only edition: GETs read the JSON files the export wrote under data/, reader state lives in
 * localStorage, and the calls that drive the practice repository or the IDE are refused (their buttons are not shown).
 */
@Injectable()
export class StaticApiService extends ApiService {
  private readonly files = inject(HttpClient);
  private readonly cache = new Map<string, Promise<unknown>>();

  /** data/… is resolved against <base href>, so the site works from any sub-path. */
  private data<T>(file: string): Promise<T> {
    let p = this.cache.get(file);
    if (!p) { p = firstValueFrom(this.files.get<T>(`data/${file}`)); this.cache.set(file, p); p.catch(() => this.cache.delete(file)); }
    return p.then((v) => structuredClone(v) as T);
  }
  private state(): LocalState {
    const s = load<Partial<LocalState>>(STATE_KEY, {});
    return { read: s.read ?? {}, quiz: s.quiz ?? {} };
  }

  override async curriculum(): Promise<Curriculum> {
    const [cur, st] = [await this.data<Curriculum>('curriculum.json'), this.state()];
    const lessons = cur.phases.flatMap((p) => p.lessons);
    for (const l of lessons) { l.status = st.read[l.id] ? 'passed' : 'not-started'; l.quiz = st.quiz[l.id]; }
    cur.currentLesson = (lessons.find((l) => l.status !== 'passed') ?? lessons[0]).id;
    cur.firstRunDone = true;
    return cur;
  }

  override async progress(): Promise<ProgressSummary> {
    const [p, st] = [await this.data<ProgressSummary>('progress.json'), this.state()];
    for (const ph of p.phases) {
      for (const l of ph.lessons) { l.status = st.read[l.id] ? 'passed' : 'not-started'; l.quiz = st.quiz[l.id]; }
      ph.passed = ph.lessons.filter((l) => l.status === 'passed').length;
      ph.applied = 0;
      ph.percent = ph.percentDone = ph.total ? Math.round((ph.passed / ph.total) * 100) : 0;
    }
    const lessons = p.phases.flatMap((ph) => ph.lessons);
    const current = lessons.find((l) => l.status !== 'passed') ?? lessons[0];
    p.passed = p.unaided = lessons.filter((l) => l.status === 'passed').length;
    p.applied = p.started = p.revealed = 0;
    p.percent = p.percentDone = p.total ? Math.round((p.passed / p.total) * 100) : 0;
    p.currentLesson = current.id; p.currentTitle = current.title; p.firstRunDone = true;
    return p;
  }

  override async lesson(id: string): Promise<Lesson> {
    const [l, st] = [await this.data<Lesson>(`lessons/${encodeURIComponent(id)}.json`), this.state()];
    l.read = !!st.read[id];
    l.status = l.read ? 'passed' : 'not-started';
    l.quizRecord = st.quiz[id];
    return l;
  }

  override async markRead(id: string) {
    const st = this.state(); st.read[id] = true; save(STATE_KEY, st);
    return { lesson: id, read: true };
  }

  /** Graded in the browser from the exported answer key (the same shape the server's grader returns). */
  override async quiz(id: string, answers: Record<string, number>): Promise<QuizResult> {
    const key = await this.data<QuizKey>(`quiz/${encodeURIComponent(id)}.json`);
    const results: GradedQuestion[] = key.map((q) => {
      const raw = answers[q.id];
      const chosen = typeof raw === 'number' && raw >= 0 && raw < q.options.length ? raw : null;
      return { ...q, chosen, correct: chosen === q.correctIndex };
    });
    const graded = { score: results.filter((r) => r.correct).length, total: results.length, results };
    const st = this.state(); st.quiz[id] = { score: graded.score, total: graded.total }; save(STATE_KEY, st);
    return graded;
  }

  override hint(id: string, level: number) { return this.data<Hint[]>(`hints/${encodeURIComponent(id)}.json`).then((h) => h[level - 1] ?? Promise.reject(new Error('No such hint'))); }

  override async highlights(id: string) { return { lesson: id, highlights: load<Highlight[]>(highlightsKey(id), []) }; }
  override async saveHighlights(id: string, highlights: Highlight[]) { save(highlightsKey(id), highlights); return { lesson: id, highlights }; }
  override async clearHighlights(id: string) { try { localStorage.removeItem(highlightsKey(id)); } catch { /* ignore */ } return { lesson: id }; }
  override async highlightSummary() {
    const cur = await this.data<Curriculum>('curriculum.json');
    const lessons = cur.phases.flatMap((p) => p.lessons).map((l) => ({ lesson: l.id, list: load<Highlight[]>(highlightsKey(l.id), []) }))
      .filter((x) => x.list.length).map((x) => ({ lesson: x.lesson, count: x.list.length, notes: x.list.filter((h) => !!h.note).length }));
    return { lessons };
  }

  /** Settings: the exported defaults and ranges, with the reader's choices from localStorage. There is no IDE to open. */
  private async settingsResponse(patch?: Partial<Settings>, reset = false): Promise<SettingsResponse> {
    const base = await this.data<SettingsResponse>('settings.json');
    const stored = reset ? {} : load<Partial<Settings>>(SETTINGS_KEY, {});
    const settings = { ...base.defaults, ...stored, ...patch, ideOpenByDefault: false } as Settings;
    return { settings, defaults: { ...base.defaults, ideOpenByDefault: false }, ranges: base.ranges };
  }
  override settings() { return this.settingsResponse(); }
  override settingsSave(s: Settings) { return this.settingsResponse(s); }
  override settingsReset() { return this.settingsResponse(undefined, true); }

  override async ideStatus(): Promise<IdeStatus> { return { enabled: false, installed: false, running: false, ready: false, url: '', folder: '', restarts: 0, openMethod: 'none', embedUrl: '' }; }
  override async ideTheme() { return { ok: true }; }
  override async setupStatus(): Promise<SetupStatus> { return { state: 'ready', step: '', log: [], referencePresent: false, practicePresent: false }; }

  override startLesson() { return unavailable('Starting a lesson'); }
  override diff() { return unavailable('The solution diff'); }
  override applySolution() { return unavailable('Applying the solution'); }
  override applySolutionFile() { return unavailable('Applying the solution'); }
  override reset() { return unavailable('Resetting a lesson'); }
  override compare() { return unavailable('Checking your work'); }
  override reveal() { return unavailable('The solution'); }
  override ideStart() { return unavailable('The embedded IDE'); }
  override ideOpen() { return unavailable('The embedded IDE'); }
  override ideOpenDesktop() { return unavailable('The IDE'); }
  override setupPrepare() { return unavailable('The practice repository'); }
  override streamChecks(_id: string, onEvent: Parameters<ApiService['streamChecks']>[1], onClose: () => void): () => void {
    queueMicrotask(() => { onEvent({ type: 'error', message: 'Checks need the full course running on your machine. This is the read-only edition.' }); onClose(); });
    return () => { /* nothing to abort */ };
  }
}
