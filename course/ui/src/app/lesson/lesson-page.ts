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
const SHEET_KEY = 'ledger-course.sheet-full';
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
  protected readonly sheetFull = signal<boolean>(LessonPage.readBool(SHEET_KEY, false));
  protected readonly sheetDragging = signal(false);
  protected readonly sheetDragH = signal<number | undefined>(undefined);
  protected readonly iframeFocused = signal(false);
  protected readonly practiceReady = computed(() => this.store.setup()?.practicePresent ?? this.lesson()?.practicePresent ?? false);

  private readonly split = viewChild<ElementRef<HTMLElement>>('split');
  private readonly lessonCol = viewChild<ElementRef<HTMLElement>>('lessonCol');
  private readonly drawer = viewChild(BuildDrawer);
  private readonly ideStack = viewChild<ElementRef<HTMLElement>>('ideStack');

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
    // keyboard shortcuts cannot reach us while the code-server iframe has focus: surface a hint
    const onBlur = () => setTimeout(() => this.iframeFocused.set(document.activeElement?.tagName === 'IFRAME'), 0);
    const onFocus = () => this.iframeFocused.set(false);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    this.destroyRef.onDestroy(() => { window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus); });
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
    // the build panel must stay usable without the IDE
    if (this.ideHidden() && !this.drawerOpen()) this.drawerOpen.set(true);
    try { localStorage.setItem(IDE_KEY, String(this.ideHidden())); } catch { /* ignore */ }
  }

  toggleSheetFull(): void {
    this.sheetFull.update((v) => !v);
    if (!this.drawerOpen()) this.drawerOpen.set(true);
    try { localStorage.setItem(SHEET_KEY, String(this.sheetFull())); } catch { /* ignore */ }
  }

  /** Drag the sheet's grab handle: live height while dragging, then snap to closed / 48% / full. */
  startSheetDrag(ev: PointerEvent): void {
    const stack = this.ideStack()?.nativeElement;
    if (!stack || this.ideHidden()) return;
    ev.preventDefault();
    const rect = stack.getBoundingClientRect();
    const startY = ev.clientY;
    let moved = false;
    this.sheetDragging.set(true);
    const move = (e: PointerEvent) => {
      if (Math.abs(e.clientY - startY) > 2) moved = true;
      const h = Math.min(rect.height - 8, Math.max(120, rect.bottom - e.clientY));
      this.sheetDragH.set(Math.round(h));
    };
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const h = rect.bottom - e.clientY;
      this.sheetDragging.set(false);
      this.sheetDragH.set(undefined);
      if (!moved) return; // a plain click on the handle does nothing destructive
      if (h < 120) { this.drawerOpen.set(false); try { localStorage.setItem(DRAWER_KEY, 'false'); } catch { /* ignore */ } return; }
      const full = h > rect.height * 0.74;
      this.sheetFull.set(full);
      try { localStorage.setItem(SHEET_KEY, String(full)); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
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
