import { Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ApiService, type Lesson, errorMessage } from '../core/api.service';
import { CourseStore } from '../core/course.store';
import { ShortcutsService } from '../core/shortcuts.service';
import { ToastService } from '../core/toast.service';
import { LessonArticle } from './lesson-article';
import { Quiz } from './quiz';
import { BuildDrawer } from './build-drawer';
import { IdePane } from './ide-pane';

const SPLIT_KEY = 'ledger-course.split';
const DRAWER_KEY = 'ledger-course.drawer';
const IDE_KEY = 'ledger-course.ide-hidden';
const MIN_LEFT = 420;
const MIN_RIGHT = 360;

@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink, LessonArticle, Quiz, BuildDrawer, IdePane],
  templateUrl: './lesson-page.html',
  styleUrl: './lesson-page.css',
  host: { '[class.is-dragging]': 'dragging()' },
})
export class LessonPage implements OnDestroy {
  readonly id = input.required<string>();

  private readonly api = inject(ApiService);
  protected readonly store = inject(CourseStore);
  private readonly shortcuts = inject(ShortcutsService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly lesson = signal<Lesson | undefined>(undefined);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly dragging = signal(false);
  protected readonly splitPct = signal<number>(LessonPage.readNum(SPLIT_KEY, 54));
  protected readonly drawerOpen = signal<boolean>(LessonPage.readBool(DRAWER_KEY, true));
  protected readonly ideHidden = signal<boolean>(LessonPage.readBool(IDE_KEY, false));
  protected readonly ideUrl = signal<string | undefined>(undefined);
  protected readonly practiceReady = computed(() => this.store.setup()?.practicePresent ?? this.lesson()?.practicePresent ?? false);

  private readonly split = viewChild<ElementRef<HTMLElement>>('split');
  private readonly lessonCol = viewChild<ElementRef<HTMLElement>>('lessonCol');
  private readonly drawer = viewChild(BuildDrawer);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
    this.shortcuts.actions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((a) => {
      if (a === 'check') void this.drawer()?.runChecks();
      else if (a === 'hint') void this.drawer()?.nextHint();
      else if (a === 'toggle-drawer') this.toggleDrawer();
    });
  }

  ngOnDestroy(): void {
    this.store.activeLesson.set(undefined);
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(undefined);
    this.ideUrl.set(undefined);
    try {
      const l = await this.api.lesson(id);
      this.lesson.set(l);
      this.store.activeLesson.set({ id: l.id, title: l.title, phase: l.phase, phaseTitle: l.phaseTitle, prev: l.prev, next: l.next });
      document.title = `${l.id !== 'sample' ? l.id + ' · ' : ''}${l.title} — Ledger course`;
      this.lessonCol()?.nativeElement.scrollTo({ top: 0 });
      void this.store.refresh();
    } catch (e) {
      this.error.set(errorMessage(e));
      this.lesson.set(undefined);
    } finally {
      this.loading.set(false);
    }
  }

  /** Called by the drawer after start/check/reset/apply so status chips and the sidebar update. */
  async refreshLesson(): Promise<void> {
    const id = this.id();
    try {
      const l = await this.api.lesson(id);
      this.lesson.set(l);
      void this.store.refresh();
    } catch { /* keep what we have */ }
  }

  async openFile(path: string): Promise<void> {
    try {
      const r = await this.api.ideOpen(path);
      if (r.ok) { this.toasts.show(`Opened ${path} in the IDE`); return; }
      if (!r.exists) { this.toasts.show(r.message ?? `${path} does not exist yet — create it in the IDE`, 'info'); return; }
      // fall back: reload the iframe with a URL that opens the file
      this.ideUrl.set(r.url + `&t=${Date.now()}`);
      this.ideHidden.set(false);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  toggleDrawer(): void {
    this.drawerOpen.update((v) => !v);
    try { localStorage.setItem(DRAWER_KEY, String(this.drawerOpen())); } catch { /* ignore */ }
  }

  toggleIde(): void {
    this.ideHidden.update((v) => !v);
    try { localStorage.setItem(IDE_KEY, String(this.ideHidden())); } catch { /* ignore */ }
  }

  goNext(): void {
    const n = this.lesson()?.next;
    if (n) void this.router.navigate(['/lesson', n.id]);
  }

  // ---------------------------------------------------------------- split pane
  startDrag(ev: PointerEvent): void {
    const el = this.split()?.nativeElement;
    if (!el) return;
    ev.preventDefault();
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
    this.dragging.set(true);
    const rect = el.getBoundingClientRect();
    const move = (e: PointerEvent) => {
      const x = e.clientX - rect.left;
      const minPct = (MIN_LEFT / rect.width) * 100;
      const maxPct = 100 - (MIN_RIGHT / rect.width) * 100;
      const pct = Math.min(maxPct, Math.max(minPct, (x / rect.width) * 100));
      this.splitPct.set(Math.round(pct * 10) / 10);
    };
    const up = () => {
      this.dragging.set(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      try { localStorage.setItem(SPLIT_KEY, String(this.splitPct())); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  onHandleKey(ev: KeyboardEvent): void {
    const step = ev.shiftKey ? 10 : 2;
    if (ev.key === 'ArrowLeft') this.splitPct.update((p) => Math.max(25, p - step));
    else if (ev.key === 'ArrowRight') this.splitPct.update((p) => Math.min(75, p + step));
    else if (ev.key === 'Home') this.splitPct.set(35);
    else if (ev.key === 'End') this.splitPct.set(65);
    else return;
    ev.preventDefault();
    try { localStorage.setItem(SPLIT_KEY, String(this.splitPct())); } catch { /* ignore */ }
  }

  resetSplit(): void {
    this.splitPct.set(54);
    try { localStorage.setItem(SPLIT_KEY, '54'); } catch { /* ignore */ }
  }

  private static readNum(key: string, fallback: number): number {
    try { const v = Number(localStorage.getItem(key)); return Number.isFinite(v) && v >= 25 && v <= 75 ? v : fallback; } catch { return fallback; }
  }
  private static readBool(key: string, fallback: boolean): boolean {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v === 'true'; } catch { return fallback; }
  }
}
