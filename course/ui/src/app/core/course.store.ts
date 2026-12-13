import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService, type Curriculum, type CurriculumLesson, type IdeStatus, type ProgressSummary, type SetupStatus } from './api.service';

/** App-wide state: curriculum + progress, IDE and setup status, sidebar collapse. */
@Injectable({ providedIn: 'root' })
export class CourseStore {
  private readonly api = inject(ApiService);

  readonly curriculum = signal<Curriculum | undefined>(undefined);
  readonly progress = signal<ProgressSummary | undefined>(undefined);
  readonly ide = signal<IdeStatus | undefined>(undefined);
  readonly setup = signal<SetupStatus | undefined>(undefined);
  readonly sidebarOpen = signal<boolean>(CourseStore.readBool('ledger-course.sidebar', typeof window !== 'undefined' ? window.innerWidth > 1180 : true));
  readonly loadError = signal<string | undefined>(undefined);
  /** The lesson currently open in the lesson view (drives breadcrumb, prev/next, sidebar highlight). */
  readonly activeLesson = signal<{ id: string; title: string; phase: number; phaseTitle: string; prev?: { id: string; title: string }; next?: { id: string; title: string } } | undefined>(undefined);

  readonly lessons = computed<CurriculumLesson[]>(() => this.curriculum()?.phases.flatMap((p) => p.lessons) ?? []);
  readonly passedCount = computed(() => this.lessons().filter((l) => l.status === 'passed').length);
  readonly totalCount = computed(() => this.lessons().length);
  readonly percent = computed(() => (this.totalCount() ? Math.round((this.passedCount() / this.totalCount()) * 100) : 0));
  readonly preparing = computed(() => this.setup()?.state === 'preparing');

  private ideTimer: ReturnType<typeof setTimeout> | undefined;
  private setupTimer: ReturnType<typeof setTimeout> | undefined;

  async refresh(): Promise<void> {
    try {
      const [cur, prog] = await Promise.all([this.api.curriculum(), this.api.progress()]);
      this.curriculum.set(cur);
      this.progress.set(prog);
      this.loadError.set(undefined);
    } catch (e) {
      this.loadError.set('The helper server is not reachable. Is `npm start` running?');
      console.warn('[course] refresh failed', e);
    }
  }

  lessonById(id: string): CurriculumLesson | undefined {
    return this.lessons().find((l) => l.id === id);
  }

  phaseOf(id: string) {
    return this.curriculum()?.phases.find((p) => p.lessons.some((l) => l.id === id));
  }

  /** True for the ~170 ms the sidebar eases out before its column actually closes. */
  readonly sidebarLeaving = signal(false);

  toggleSidebar(): void {
    const persist = () => { try { localStorage.setItem('ledger-course.sidebar', String(this.sidebarOpen())); } catch { /* ignore */ } };
    const d = document.documentElement.dataset;
    const still = d['tool'] === '1' || d['motion'] === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.sidebarOpen() && !still && !this.sidebarLeaving()) {
      this.sidebarLeaving.set(true);
      setTimeout(() => { this.sidebarOpen.set(false); this.sidebarLeaving.set(false); persist(); }, 170);
      return;
    }
    this.sidebarOpen.update((v) => !v);
    persist();
  }

  /** Poll IDE status until ready (or give up after ~90 s). */
  watchIde(): void {
    if (this.ideTimer) return;
    const started = Date.now();
    const tick = async () => {
      try {
        const st = await this.api.ideStatus();
        this.ide.set(st);
        if (st.ready || !st.enabled || !st.installed || Date.now() - started > 90000) { this.ideTimer = undefined; return; }
      } catch { /* server hiccup */ }
      this.ideTimer = setTimeout(tick, 1500);
    };
    void tick();
  }

  /** Poll setup status while the practice repo is being prepared. */
  watchSetup(): void {
    if (this.setupTimer) return;
    const tick = async () => {
      try {
        const st = await this.api.setupStatus();
        const wasPreparing = this.setup()?.state === 'preparing';
        this.setup.set(st);
        if (wasPreparing && st.state !== 'preparing') { void this.refresh(); this.watchIde(); }
        if (st.state !== 'preparing') { this.setupTimer = undefined; return; }
      } catch { /* retry */ }
      this.setupTimer = setTimeout(tick, 1200);
    };
    void tick();
  }

  async prepare(): Promise<void> {
    const st = await this.api.setupPrepare();
    this.setup.set(st);
    this.watchSetup();
  }

  private static readBool(key: string, fallback: boolean): boolean {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v === 'true';
    } catch { return fallback; }
  }
}
