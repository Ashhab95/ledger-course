import { READ_ONLY } from '../core/edition';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../core/course.store';

const KEY = 'ledger-course.sidebar.phases';

/**
 * Curriculum sidebar: dense single-line rows (~38px pitch), collapsible phases (only the active / in-progress phases
 * start open), checkmarks for passed lessons, a hollow "soon" dot for lessons whose content is not written yet,
 * and the current lesson scrolled into view.
 */
@Component({
  selector: 'app-sidebar',
  imports: [RouterLink],
  template: `
    <aside class="side scroll" [attr.aria-hidden]="!open()" [inert]="!open() ? true : null">
      <div class="side__head">
        <span class="side__title">Lessons</span>
        <span class="side__count">{{ store.passedCount() }} of {{ store.totalCount() }} {{ readOnly ? 'read' : 'passed' }}</span>
        <button class="side__hide" type="button" (click)="store.toggleSidebar()" title="Hide the lesson list (⌘⇧S). The Lessons button on the left brings it back." aria-label="Hide the lesson list">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8.5 3.5-4.5 4.5 4.5 4.5M12.5 3.5 8 8l4.5 4.5"/></svg>
        </button>
      </div>
      <div class="progress side__bar"><span [style.--p]="store.percent() / 100"></span></div>
      @if (store.curriculum(); as cur) {
        @for (phase of cur.phases; track phase.id) {
          @let expanded = isOpen(phase.id);
          @let done = passedIn(phase);
          <section class="phase" [class.phase--active]="phase.id === activePhase()" [class.phase--done]="done === phase.lessons.length">
            <button class="phase__head" type="button" (click)="toggle(phase.id)" [attr.aria-expanded]="expanded" [attr.aria-controls]="'phase-' + phase.id">
              <svg class="chev" [class.chev--open]="expanded" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>
              <span class="phase__num">{{ phase.id }}</span>
              <span class="phase__title">{{ phase.title }}</span>
              <span class="phase__count" [class.phase__count--done]="done === phase.lessons.length">{{ done }}/{{ phase.lessons.length }}</span>
            </button>
            @if (expanded) {
              <ol class="lessons" [id]="'phase-' + phase.id">
                @for (l of phase.lessons; track l.id) {
                  <li>
                    <a class="lesson" [routerLink]="['/lesson', l.id]" (click)="onNavigate()" [class.lesson--current]="l.id === activeId()" [class.lesson--passed]="l.status === 'passed'" [class.lesson--soon]="!l.available" [attr.aria-current]="l.id === activeId() ? 'page' : null" [title]="l.available ? l.title : l.title + ' — content coming soon'">
                      <span class="lesson__mark" aria-hidden="true">
                        @if (l.status === 'passed') {
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>
                        } @else if (l.applied) {
                          <span class="dot dot--applied" title="Solution applied"></span>
                        } @else if (l.status === 'started') {
                          <span class="dot dot--started"></span>
                        } @else if (!l.available) {
                          <span class="dot dot--soon"></span>
                        } @else {
                          <span class="dot"></span>
                        }
                      </span>
                      <span class="lesson__num">{{ l.id }}</span>
                      <span class="lesson__title">{{ l.title }}</span>
                      <span class="visually-hidden">{{ l.status === 'passed' ? ' (passed)' : l.applied ? ' (solution applied)' : l.status === 'started' ? ' (in progress)' : !l.available ? ' (coming soon)' : '' }}</span>
                    </a>
                  </li>
                }
              </ol>
            }
          </section>
        }
        @if (cur.sample && dev) {
          <section class="phase phase--dev">
            <ol class="lessons">
              <li><a class="lesson" routerLink="/lesson/sample" (click)="onNavigate()" [class.lesson--current]="activeId() === 'sample'"><span class="lesson__mark"><span class="dot"></span></span><span class="lesson__num">S</span><span class="lesson__title">Sample lesson (dev)</span></a></li>
            </ol>
          </section>
        }
        @if (hasUnavailable()) { <p class="legend"><span class="dot dot--soon"></span> content coming soon</p> }
      } @else {
        <div class="side__empty"><span class="spinner"></span> Loading curriculum…</div>
      }
    </aside>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .side { width: var(--sidebar-w); height: 100%; padding: 22px 14px 28px 16px; border-right: 1px solid var(--border); background: var(--bg); }
    .side__head { display: flex; align-items: center; gap: 8px; padding: 0 0 10px 4px; }
    .side__count { margin-left: auto; }
    .side__hide { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--muted); cursor: pointer; transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease); }
    .side__hide:hover { background: var(--fill); color: var(--text); }
    .side__hide:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .side__hide svg { width: 14px; height: 14px; }
    .side__title { font-size: 15px; font-weight: 650; color: var(--text); }
    .side__count { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .side__bar { margin: 0 4px 16px; }
    .side__empty { display: flex; gap: 8px; align-items: center; color: var(--muted); padding: 12px; font-size: 13px; }
    .phase { margin-bottom: 2px; }
    .phase__head { display: grid; grid-template-columns: 12px 16px 1fr auto; align-items: center; gap: 8px; width: 100%; padding: 8px 6px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--text-2); font-size: 13.5px; font-weight: 600; text-align: left; line-height: 1.3; }
    .phase__head:hover { background: var(--fill); color: var(--text); }
    .phase--active .phase__head { color: var(--text); }
    .chev { width: 12px; height: 12px; color: var(--faint); transition: transform var(--t-fast) var(--ease); }
    .chev--open { transform: rotate(90deg); }
    .phase__num { font-size: 12px; color: var(--faint); font-variant-numeric: tabular-nums; }
    .phase__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .phase__count { font-size: 11.5px; color: var(--faint); font-variant-numeric: tabular-nums; }
    .phase__count--done { color: var(--success); }
    .lessons { list-style: none; margin: 2px 0 8px 11px; padding: 0; border-left: 1px solid var(--border); animation: fade-in var(--t) var(--ease) both; }
    .lesson { position: relative; display: grid; grid-template-columns: 16px 22px 1fr; align-items: center; gap: 6px; min-height: 34px; padding: 5px 8px 5px 12px; margin-left: -1px; border-left: 1px solid transparent; color: var(--muted); font-size: 13.5px; line-height: 1.3; }
    .lesson:hover { color: var(--text); text-decoration: none; }
    .lesson--current { color: var(--accent); font-weight: 600; border-left-color: var(--accent); }
    .lesson--soon { color: var(--faint); }
    .lesson__mark { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--success); }
    .lesson__mark svg { width: 14px; height: 14px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--border-strong); }
    .dot--started { background: var(--accent); }
    .dot--applied { background: transparent; border: 1.5px dashed var(--warning); width: 9px; height: 9px; }
    .dot--soon { background: transparent; border: 1.5px solid var(--faint); width: 7px; height: 7px; }
    .lesson__num { font-size: 12px; color: var(--faint); font-variant-numeric: tabular-nums; }
    .lesson--current .lesson__num { color: var(--accent); }
    .lesson__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .phase--dev .lessons { border-left-color: transparent; margin-top: 8px; }
    @media (min-width: 2200px) { .side__title { font-size: 17px; } .side__count { font-size: 14px; } .phase__head { font-size: 15.5px; padding: 9px 6px; } .lesson { font-size: 15.5px; min-height: 38px; } .lesson__num, .phase__num, .phase__count { font-size: 13.5px; } }
    .legend { display: flex; align-items: center; gap: 8px; margin: 14px 0 0; padding: 0 10px; font-size: 11.5px; color: var(--faint); }
  `,
})
export class Sidebar {
  protected readonly readOnly = READ_ONLY;
  readonly open = input<boolean>(true);
  protected readonly store = inject(CourseStore);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly activeId = computed(() => this.store.activeLesson()?.id);
  /** The development sample lesson is listed only with ?dev=1 (remembered for the browser session). */
  protected readonly dev = Sidebar.devFlag();
  protected readonly hasUnavailable = computed(() => this.store.lessons().some((l) => !l.available));
  protected readonly activePhase = computed(() => this.store.activeLesson()?.phase ?? this.store.phaseOf(this.store.progress()?.currentLesson ?? '')?.id);
  /** Phases the learner explicitly opened/closed (persisted for the session); undefined = automatic. */
  private readonly manual = signal<Record<number, boolean>>(Sidebar.readManual());

  constructor() {
    // keep the current lesson in view when it changes (after the DOM has updated)
    effect(() => {
      const id = this.activeId();
      if (!id) return;
      untracked(() => {
        const t = setTimeout(() => document.querySelector<HTMLElement>('app-sidebar .lesson--current')?.scrollIntoView({ block: 'nearest' }), 60);
        this.destroyRef.onDestroy(() => clearTimeout(t));
      });
    });
  }

  isOpen(phaseId: number): boolean {
    const m = this.manual()[phaseId];
    if (m !== undefined) return m;
    if (phaseId === this.activePhase()) return true;
    const phase = this.store.curriculum()?.phases.find((p) => p.id === phaseId);
    if (!phase) return false;
    const passed = this.passedIn(phase);
    const touched = phase.lessons.some((l) => l.status !== 'not-started');
    return touched && passed < phase.lessons.length; // in progress
  }

  passedIn(phase: { lessons: Array<{ status: string }> }): number {
    return phase.lessons.filter((l) => l.status === 'passed').length;
  }

  toggle(phaseId: number): void {
    const next = { ...this.manual(), [phaseId]: !this.isOpen(phaseId) };
    this.manual.set(next);
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }

  /** On narrow viewports the sidebar is an overlay: close it after choosing a lesson. */
  onNavigate(): void {
    if (window.innerWidth <= 1180 && this.store.sidebarOpen()) this.store.toggleSidebar();
  }

  private static devFlag(): boolean {
    try {
      if (new URLSearchParams(window.location.search).get('dev') === '1') sessionStorage.setItem('ledger-course.dev', '1');
      return sessionStorage.getItem('ledger-course.dev') === '1';
    } catch { return false; }
  }

  private static readManual(): Record<number, boolean> {
    try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<number, boolean>; } catch { return {}; }
  }
}
