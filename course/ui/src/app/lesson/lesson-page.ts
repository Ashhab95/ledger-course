import { ApplicationRef, Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ApiService, type Lesson, errorMessage } from '../core/api.service';
import { READ_ONLY, REPO_URL } from '../core/edition';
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
import { SHEET_CLOSE_BELOW, SHEET_MIN, SPLIT_DEFAULT, type SheetRelease, clampSplit, sheetFromPointer, sheetHeight, sheetKey, sheetMax, sheetRelease, splitFromPointer, splitKey, splitRange, trackDrag } from './pane-sizing';

const SPLIT_KEY = 'ledger-course.split';
const DRAWER_KEY = 'ledger-course.drawer';
const SHEET_KEY = 'ledger-course.sheet-full';
/** Below this window width the lesson list is collapsed while the IDE is open, so the lesson column keeps ≥ ~700px on a 14-inch screen. */
const AUTO_COLLAPSE_BELOW = 1800;

export type PaneMode = 'toc' | 'build' | 'ide';

@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink, LessonArticle, Quiz, BuildDrawer, IdePane, SegmentedThumb],
  templateUrl: './lesson-page.html',
  styleUrl: './lesson-page.css',
  host: { '[class.is-dragging]': 'dragging()', '[class.is-sheet-dragging]': 'sheetDragging()' },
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
  /** Live divider position while it is dragged; otherwise the remembered one applies. */
  private readonly splitDrag = signal<number | undefined>(undefined);
  /** Width of the lesson | IDE split and height of the IDE pane, kept current by a ResizeObserver so remembered sizes are re-clamped when the window changes. */
  protected readonly splitW = signal(0);
  protected readonly paneH = signal(0);
  protected readonly splitPct = computed(() => clampSplit(this.splitDrag() ?? this.settings.settings().splitPct, this.splitW()));
  protected readonly splitBounds = computed(() => { const r = splitRange(this.splitW()); return { min: Math.round(r.min), max: Math.round(r.max) }; });
  protected readonly drawerOpen = signal<boolean>(LessonPage.readBool(DRAWER_KEY, true));
  /** What the right-hand pane shows: the page contents, the build tools, or the IDE (with the build tools as a sheet). */
  protected readonly mode = signal<PaneMode>(READ_ONLY ? 'toc' : LessonPage.queryMode() ?? (this.settings.settings().ideOpenByDefault ? 'ide' : 'toc'));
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
  /** True while the handle is dragged low enough that letting go closes the sheet. */
  protected readonly sheetClosing = signal(false);
  protected readonly sheetEasing = signal(false);
  private sheetEaseTimer: ReturnType<typeof setTimeout> | undefined;
  /** The sheet's height in px: full, the remembered height or the default, clamped to the pane as it is now. */
  protected readonly sheetH = computed(() => {
    const paneH = this.paneH();
    return paneH > 0 ? sheetHeight({ paneH, remembered: this.settings.settings().sheetHeight, full: this.sheetFull(), dragH: this.sheetDragH() }) : undefined;
  });
  protected readonly sheetMin = SHEET_MIN;
  protected readonly sheetMaxH = computed(() => sheetMax(this.paneH()));
  protected readonly iframeFocused = signal(false);
  protected readonly practiceReady = computed(() => this.store.setup()?.practicePresent ?? this.lesson()?.practicePresent ?? false);

  private readonly split = viewChild<ElementRef<HTMLElement>>('split');
  private readonly lessonCol = viewChild<ElementRef<HTMLElement>>('lessonCol');
  private readonly drawer = viewChild(BuildDrawer);
  private readonly ideStack = viewChild<ElementRef<HTMLElement>>('ideStack');

  constructor() {
    // sizes of the split and of the IDE pane (both exist only once a lesson is shown)
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
      for (const e of entries) {
        if (e.target === this.split()?.nativeElement) this.splitW.set(Math.round(e.contentRect.width));
        else if (e.target === this.ideStack()?.nativeElement) this.paneH.set(Math.round(e.contentRect.height));
      }
    }) : undefined;
    effect((onCleanup) => {
      const els = [this.split()?.nativeElement, this.ideStack()?.nativeElement].filter((x): x is HTMLElement => !!x);
      for (const el of els) sizes?.observe(el);
      onCleanup(() => { for (const el of els) sizes?.unobserve(el); });
    });
    this.destroyRef.onDestroy(() => sizes?.disconnect());
    // the divider position used to live only in this browser: carry it over once
    effect(() => {
      if (!this.settings.loaded()) return;
      untracked(() => {
        try {
          const old = Number(localStorage.getItem(SPLIT_KEY));
          if (localStorage.getItem(SPLIT_KEY) !== null) {
            localStorage.removeItem(SPLIT_KEY);
            if (old >= 25 && old <= 75 && this.settings.settings().splitPct === SPLIT_DEFAULT && old !== SPLIT_DEFAULT) this.settings.update({ splitPct: old });
          }
        } catch { /* private mode */ }
      });
    });
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
    // the Settings default decides the pane until the reader picks one on this page
    // (read through a computed: the effect must run when THIS setting changes, not on every settings change; switching
    // the theme used to re-run it and pop the IDE open)
    const ideByDefault = computed(() => this.settings.settings().ideOpenByDefault);
    effect(() => {
      const open = ideByDefault();
      untracked(() => { if (!this.modeTouched && !READ_ONLY) this.mode.set(open ? 'ide' : 'toc'); });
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
      else if (a === 'hint') { if (this.lesson()?.hasTask === false) return; this.showDrawer(); void this.drawer()?.nextHint(); }
      else if (a === 'toggle-drawer') this.toggleDrawer();
    });
  }

  ngOnDestroy(): void {
    this.store.activeLesson.set(undefined);
    if (this.collapsedSidebar) this.store.sidebarOpen.set(true);
    cancelAnimationFrame(this.scrollRaf);
    clearTimeout(this.paneTimer);
    clearTimeout(this.sheetEaseTimer);
    void this.hl.flush();
  }

  setMode(m: PaneMode): void {
    if (READ_ONLY && m !== 'toc') return;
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

  /** The modes a lesson offers: a reading-only lesson has no Build pane. */
  protected readonly shownModes = computed(() => (this.readOnly ? this.modes.filter((m) => m.id === 'toc') : this.lesson()?.hasTask === false ? this.modes.filter((m) => m.id !== 'build') : this.modes));
  /** The static site: no practice repository and no IDE, so every lesson is read, not built. */
  protected readonly readOnly = READ_ONLY;
  protected readonly repoUrl = REPO_URL;
  protected readonly marking = signal(false);

  /** Reading-only lessons are done once they have been read. */
  async markRead(): Promise<void> {
    const l = this.lesson();
    if (!l || l.hasTask || this.marking()) return;
    this.marking.set(true);
    try {
      await this.api.markRead(l.id);
      await this.refreshLesson();
      this.toasts.success(l.next ? `Lesson ${l.id} marked as read. Next: lesson ${l.next.id}.` : `Lesson ${l.id} marked as read.`);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.marking.set(false);
    }
  }

  /** Make the build tools visible in whatever layout is active. */
  private showDrawer(): void {
    if (this.mode() === 'toc') this.setMode('build');
    else if (this.mode() === 'ide' && !this.drawerOpen()) this.drawerOpen.set(true);
  }

  /** The prominent button: run the checks, then compare the files with the answer key. */
  checkMyWork(): void {
    if (this.lesson() && !this.lesson()!.hasTask) { this.toasts.show('This is a reading lesson: there is nothing to check. Mark it as read when you are done.'); return; }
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
      // a reading-only lesson has no build tools: it opens as a wide reading page (the IDE stays one click away)
      if (READ_ONLY || (!l.hasTask && (this.mode() === 'build' || !this.modeTouched))) this.mode.set('toc');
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
    if (this.lesson()?.hasTask === false) return;
    if (this.mode() !== 'ide') { this.setMode(this.mode() === 'build' ? 'toc' : 'build'); return; }
    this.drawerOpen.update((v) => !v);
    try { localStorage.setItem(DRAWER_KEY, String(this.drawerOpen())); } catch { /* ignore */ }
  }

  toggleSheetFull(): void {
    // only this toggle eases the height; drags and arrow keys change it at once
    this.sheetEasing.set(true);
    clearTimeout(this.sheetEaseTimer);
    this.sheetEaseTimer = setTimeout(() => this.sheetEasing.set(false), 340);
    this.sheetFull.update((v) => !v);
    if (!this.drawerOpen()) this.drawerOpen.set(true);
    try { localStorage.setItem(SHEET_KEY, String(this.sheetFull())); } catch { /* ignore */ }
  }

  /**
   * Drag the sheet's grab handle. The sheet's top edge follows the pointer 1:1 (pointer capture on the handle, so the
   * IDE iframe underneath cannot swallow the moves or the release); the released height is kept and remembered.
   * Releasing near the pane's bottom closes the sheet, at the very top makes it full height.
   */
  startSheetDrag(ev: PointerEvent): void {
    const stack = this.ideStack()?.nativeElement;
    const grab = (ev.target as HTMLElement | null)?.closest<HTMLElement>('.grab');
    if (!stack || !grab || this.mode() !== 'ide' || ev.button !== 0 || this.sheetDragging()) return;
    ev.preventDefault();
    const rect = stack.getBoundingClientRect();
    const paneH = rect.height;
    const current = this.sheetH() ?? sheetHeight({ paneH, remembered: this.settings.settings().sheetHeight, full: this.sheetFull() });
    const startY = ev.clientY;
    const grabOffset = startY - (rect.bottom - current);
    let moved = false;
    let raw = current;
    this.sheetDragging.set(true);
    trackDrag(grab, ev, {
      move: (e) => {
        if (!moved && Math.abs(e.clientY - startY) <= 2) return; // a click or double-click, not a drag
        moved = true;
        raw = sheetFromPointer(rect.bottom, e.clientY, grabOffset);
        this.sheetDragH.set(raw);
        this.sheetClosing.set(raw < SHEET_CLOSE_BELOW);
      },
      end: (_e, cancelled) => {
        this.sheetDragging.set(false);
        this.sheetClosing.set(false);
        if (moved && !cancelled) this.applySheet(sheetRelease(raw, paneH));
        this.sheetDragH.set(undefined);
      },
    });
  }

  /** Arrow keys on the sheet handle resize it, Home makes it as small as it goes, End full height. */
  onSheetKey(ev: KeyboardEvent): void {
    const paneH = this.paneH();
    const current = this.sheetH();
    if (!paneH || current === undefined || this.mode() !== 'ide') return;
    const r = sheetKey(ev.key, ev.shiftKey, current, paneH);
    if (!r) return;
    ev.preventDefault();
    this.applySheet(r);
  }

  private applySheet(r: SheetRelease): void {
    if (r.action === 'close') {
      // pulled down and away: it comes back at the remembered height, not full
      this.drawerOpen.set(false);
      this.sheetFull.set(false);
      try { localStorage.setItem(DRAWER_KEY, 'false'); localStorage.setItem(SHEET_KEY, 'false'); } catch { /* ignore */ }
      return;
    }
    this.sheetFull.set(r.action === 'full');
    try { localStorage.setItem(SHEET_KEY, String(r.action === 'full')); } catch { /* ignore */ }
    if (r.action === 'keep') this.settings.update({ sheetHeight: r.height });
  }

  goNext(): void {
    const n = this.lesson()?.next;
    if (n) void this.router.navigate(['/lesson', n.id]);
  }

  // ---------------------------------------------------------------- split pane
  startDrag(ev: PointerEvent): void {
    const el = this.split()?.nativeElement;
    const handle = ev.currentTarget as HTMLElement | null;
    if (!el || !handle || ev.button !== 0 || this.dragging()) return;
    ev.preventDefault();
    const rect = el.getBoundingClientRect();
    const grabOffset = ev.clientX - handle.getBoundingClientRect().left;
    const startX = ev.clientX;
    let moved = false;
    this.dragging.set(true);
    trackDrag(handle, ev, {
      move: (e) => {
        if (!moved && Math.abs(e.clientX - startX) <= 1) return;
        moved = true;
        this.splitDrag.set(splitFromPointer(e.clientX, rect.left, rect.width, grabOffset));
      },
      end: (_e, cancelled) => {
        const pct = this.splitDrag();
        this.dragging.set(false);
        if (moved && !cancelled && pct !== undefined) this.settings.update({ splitPct: pct });
        this.splitDrag.set(undefined);
      },
    });
  }

  onHandleKey(ev: KeyboardEvent): void {
    const next = splitKey(ev.key, ev.shiftKey, this.splitPct(), this.splitW());
    if (next === undefined) return;
    ev.preventDefault();
    this.settings.update({ splitPct: next });
  }

  resetSplit(): void {
    this.settings.update({ splitPct: SPLIT_DEFAULT });
  }

  private static queryMode(): PaneMode | undefined {
    try {
      const q = new URLSearchParams(window.location.search).get('pane');
      return q === 'toc' || q === 'build' || q === 'ide' ? q : undefined;
    } catch { return undefined; }
  }
  private static readBool(key: string, fallback: boolean): boolean {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v === 'true'; } catch { return fallback; }
  }
}
