import { ApplicationRef, Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ApiService, type Lesson, errorMessage } from '../core/api.service';
import { CourseStore } from '../core/course.store';
import { ScrollMemory } from '../core/scroll-memory.service';
import { SettingsService } from '../core/settings.service';
import { motionOff } from '../highlights/dom';
import { HighlightsService } from '../highlights/highlights.service';
import { SegmentedThumb } from '../shared/segmented-thumb';
import { ShortcutsService } from '../core/shortcuts.service';
import { ToastService } from '../core/toast.service';
import { LessonArticle } from './lesson-article';
import { Quiz } from './quiz';
import { BuildDrawer } from './build-drawer';
import { IdePane } from './ide-pane';

const SPLIT_KEY = 'ledger-course.split';
const DRAWER_KEY = 'ledger-course.drawer';
const SHEET_KEY = 'ledger-course.sheet-full';
const MIN_LEFT = 480;
const MIN_RIGHT = 380;
const DEFAULT_SPLIT = 50;
/** Below this window width the lesson list is collapsed while the IDE is open, so the lesson column keeps ≥ ~700px on a 14-inch screen. */
const AUTO_COLLAPSE_BELOW = 1800;

export type PaneMode = 'toc' | 'build' | 'ide';

@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink, LessonArticle, Quiz, BuildDrawer, IdePane, SegmentedThumb],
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
  private readonly settings = inject(SettingsService);
  private readonly scrollMemory = inject(ScrollMemory);
  private readonly appRef = inject(ApplicationRef);
  /** True while the pointer is over the IDE: only then is a focus move into the iframe the learner's own doing. */
  private pointerOverIde = false;
  protected readonly hl = inject(HighlightsService);
  private readonly article = viewChild(LessonArticle);
  /** Pane switch choreography: the outgoing pane eases out (170 ms), the layout swaps, the incoming pane pops in. */
  protected readonly paneState = signal<'idle' | 'leaving' | 'entering'>('idle');
  private readonly destroyRef = inject(DestroyRef);

  protected readonly lesson = signal<Lesson | undefined>(undefined);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly dragging = signal(false);
  protected readonly splitPct = signal<number>(LessonPage.readNum(SPLIT_KEY, DEFAULT_SPLIT));
  protected readonly drawerOpen = signal<boolean>(LessonPage.readBool(DRAWER_KEY, true));
  /** What the right-hand pane shows: the page contents, the build tools, or the IDE (with the build tools as a sheet). */
  protected readonly mode = signal<PaneMode>(LessonPage.queryMode() ?? (this.settings.settings().ideOpenByDefault ? 'ide' : 'toc'));
  protected readonly modes: Array<{ id: PaneMode; label: string; title: string }> = [
    { id: 'toc', label: 'On this page', title: 'Wide reading column with the page contents' },
    { id: 'build', label: 'Build', title: 'Task, hints, checks and solution beside the lesson' },
    { id: 'ide', label: 'IDE', title: 'The embedded editor on your practice repository' },
  ];
  protected readonly activeToc = signal<string | undefined>(undefined);
  private modeTouched = LessonPage.queryMode() !== undefined;
  private collapsedSidebar = false;
  private scrollRaf = 0;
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
    // the Settings default decides the pane until the reader picks one on this page
    effect(() => {
      const open = this.settings.settings().ideOpenByDefault;
      untracked(() => { if (!this.modeTouched) this.mode.set(open ? 'ide' : 'toc'); });
    });
    // with the IDE open on a laptop-sized window, fold the lesson list away so the lesson column stays wide
    effect(() => {
      const ide = this.mode() === 'ide';
      untracked(() => {
        if (ide && window.innerWidth < AUTO_COLLAPSE_BELOW && window.innerWidth > 1180 && this.store.sidebarOpen()) { this.store.sidebarOpen.set(false); this.collapsedSidebar = true; }
        else if (!ide && this.collapsedSidebar) { this.store.sidebarOpen.set(true); this.collapsedSidebar = false; }
      });
    });
    // "Your turn" solutions follow the Settings default
    effect(() => {
      const open = this.settings.settings().solutionsExpanded;
      this.lesson();
      setTimeout(() => this.lessonCol()?.nativeElement.querySelectorAll<HTMLDetailsElement>('details.solution').forEach((d) => { d.open = open; }), 0);
    });
    // keyboard shortcuts cannot reach us while the code-server iframe has focus: surface a hint
    // code-server grabs keyboard focus when it boots, which silently disables the lesson's shortcuts. Focus that moves
    // into the iframe while the pointer is NOT over the IDE is not the learner's doing: take it back. The reminder is
    // shown only when the learner really went into the editor.
    const onBlur = () => setTimeout(() => {
      const inIframe = document.activeElement?.tagName === 'IFRAME';
      if (inIframe && !this.pointerOverIde) {
        (document.activeElement as HTMLElement).blur();
        window.focus();
        this.lessonCol()?.nativeElement.focus({ preventScroll: true });
        this.iframeFocused.set(false);
        return;
      }
      this.iframeFocused.set(inIframe);
    }, 0);
    const onFocus = () => this.iframeFocused.set(false);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    this.destroyRef.onDestroy(() => { window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus); });
    this.shortcuts.actions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((a) => {
      if (a === 'check') this.checkMyWork();
      else if (a === 'hint') { this.showDrawer(); void this.drawer()?.nextHint(); }
      else if (a === 'toggle-drawer') this.toggleDrawer();
    });
  }

  ngOnDestroy(): void {
    this.store.activeLesson.set(undefined);
    if (this.collapsedSidebar) this.store.sidebarOpen.set(true);
    cancelAnimationFrame(this.scrollRaf);
    clearTimeout(this.paneTimer);
    void this.hl.flush();
  }

  setMode(m: PaneMode): void {
    this.modeTouched = true;
    if (m === this.mode()) return;
    if (motionOff()) { this.mode.set(m); this.paneState.set('idle'); return; }
    // Preferred path: one view transition for the whole swap, so the lesson column MORPHS to its new width (old and new
    // text cross-fade inside a group that resizes) while the side pane eases out and pops in. See styles.css "pane-vt".
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (doc.startViewTransition) {
      const root = document.documentElement;
      root.classList.add('pane-vt');
      const t = doc.startViewTransition(() => { this.mode.set(m); this.appRef.tick(); });
      void t.finished.catch(() => {}).finally(() => root.classList.remove('pane-vt'));
      return;
    }
    clearTimeout(this.paneTimer);
    this.pendingMode.set(m); // the pill indicator starts sliding at once
    this.paneState.set('leaving');
    this.paneTimer = setTimeout(() => {
      this.mode.set(m);
      this.pendingMode.set(undefined);
      this.paneState.set('entering');
      this.paneTimer = setTimeout(() => this.paneState.set('idle'), 320);
    }, 170);
  }
  private paneTimer: ReturnType<typeof setTimeout> | undefined;
  /** The pane the reader just asked for, while the outgoing one is still easing out. */
  protected readonly pendingMode = signal<PaneMode | undefined>(undefined);
  protected readonly shownMode = computed(() => this.pendingMode() ?? this.mode());

  // ---------------------------------------------------------------- highlights & notes
  ideHover(over: boolean): void { this.pointerOverIde = over; }

  jumpToHighlight(id: string): void { this.article()?.jumpTo(id); }

  exportHighlights(): void {
    const l = this.lesson();
    if (!l) return;
    const md = this.hl.markdown(`${l.id !== 'sample' ? `Lesson ${l.id}: ` : ''}${l.title}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    a.download = `lesson-${l.id}-highlights.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.toasts.show(`Exported ${this.hl.list().length} highlight${this.hl.list().length === 1 ? '' : 's'} as Markdown`);
  }

  snippet(text: string, n = 90): string { const t = text.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; }

  /** Make the build tools visible in whatever layout is active. */
  private showDrawer(): void {
    if (this.mode() === 'toc') this.setMode('build');
    else if (this.mode() === 'ide' && !this.drawerOpen()) this.drawerOpen.set(true);
  }

  /** The prominent button: run the checks, then compare the files with the answer key. */
  checkMyWork(): void {
    this.showDrawer();
    setTimeout(() => void this.drawer()?.runChecks(), 0);
  }

  // ---------------------------------------------------------------- "On this page"
  onScroll(): void {
    if (this.scrollRaf) return;
    this.scrollRaf = requestAnimationFrame(() => {
      this.scrollRaf = 0;
      this.trackToc();
      const pane = this.lessonCol()?.nativeElement;
      if (pane && this.lesson()) this.scrollMemory.track(`lesson:${this.lesson()!.id}`, pane.scrollTop);
    });
  }

  private trackToc(): void {
    const pane = this.lessonCol()?.nativeElement;
    const l = this.lesson();
    if (!pane || !l) return;
    const top = pane.getBoundingClientRect().top + 120;
    let current: string | undefined;
    for (const id of [...l.toc.map((t) => t.id), 'quiz']) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= top) current = id;
    }
    // at the very bottom the last entry wins even if its heading never reaches the top
    if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 4) current = l.quiz.length ? 'quiz' : l.toc.at(-1)?.id ?? current;
    this.activeToc.set(current);
  }

  goTo(ev: Event, id: string): void {
    ev.preventDefault();
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
    history.replaceState(null, '', `#${id}`);
  }

  goTop(): void {
    this.lessonCol()?.nativeElement.scrollTo({ top: 0 });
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
      void this.hl.load(l.id);
      // back/forward returns to where the reader was; a fresh visit starts at the top
      setTimeout(() => { const pane = this.lessonCol()?.nativeElement; if (!this.scrollMemory.restore(`lesson:${l.id}`, pane)) pane?.scrollTo({ top: 0, behavior: 'instant' }); }, 0);
      this.activeToc.set(undefined);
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
      this.setMode('ide');
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  toggleDrawer(): void {
    if (this.mode() !== 'ide') { this.setMode(this.mode() === 'build' ? 'toc' : 'build'); return; }
    this.drawerOpen.update((v) => !v);
    try { localStorage.setItem(DRAWER_KEY, String(this.drawerOpen())); } catch { /* ignore */ }
  }

  toggleSheetFull(): void {
    this.sheetFull.update((v) => !v);
    if (!this.drawerOpen()) this.drawerOpen.set(true);
    try { localStorage.setItem(SHEET_KEY, String(this.sheetFull())); } catch { /* ignore */ }
  }

  /** Drag the sheet's grab handle: live height while dragging, then snap to closed / 48% / full. */
  startSheetDrag(ev: PointerEvent): void {
    const stack = this.ideStack()?.nativeElement;
    if (!stack || this.mode() !== 'ide') return;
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
    this.splitPct.set(DEFAULT_SPLIT);
    try { localStorage.setItem(SPLIT_KEY, String(DEFAULT_SPLIT)); } catch { /* ignore */ }
  }

  private static queryMode(): PaneMode | undefined {
    try {
      const q = new URLSearchParams(window.location.search).get('pane');
      return q === 'toc' || q === 'build' || q === 'ide' ? q : undefined;
    } catch { return undefined; }
  }
  private static readNum(key: string, fallback: number): number {
    try { const v = Number(localStorage.getItem(key)); return Number.isFinite(v) && v >= 25 && v <= 75 ? v : fallback; } catch { return fallback; }
  }
  private static readBool(key: string, fallback: boolean): boolean {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v === 'true'; } catch { return fallback; }
  }
}
