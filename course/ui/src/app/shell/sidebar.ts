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
    <aside class="side glass scroll" [attr.aria-hidden]="!open()" [inert]="!open() ? true : null">
      <div class="side__head">
        <span class="side__title">Curriculum</span>
        <span class="chip">{{ store.passedCount() }} / {{ store.totalCount() }}</span>
      </div>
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
                      <span class="visually-hidden">{{ l.status === 'passed' ? ' (passed)' : l.status === 'started' ? ' (in progress)' : !l.available ? ' (coming soon)' : '' }}</span>
                    </a>
                  </li>
                }
              </ol>
            }
          </section>
        }
        @if (cur.sample) {
          <section class="phase phase--dev">
            <ol class="lessons">
              <li><a class="lesson" routerLink="/lesson/sample" (click)="onNavigate()" [class.lesson--current]="activeId() === 'sample'"><span class="lesson__mark"><span class="dot"></span></span><span class="lesson__num">S</span><span class="lesson__title">Sample lesson (dev)</span></a></li>
            </ol>
          </section>
        }
        <p class="legend"><span class="dot dot--soon"></span> content coming soon</p>
      } @else {
        <div class="side__empty"><span class="spinner"></span> Loading curriculum…</div>
      }
    </aside>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .side { width: var(--sidebar-w); height: 100%; padding: 10px 8px 28px; border-width: 0 1px 0 0; border-radius: 0; box-shadow: none; background: rgba(255, 255, 255, 0.03); }
    .side::before { border-radius: 0; height: 160px; inset: 0 0 auto 0; }
    .side__head { display: flex; align-items: center; justify-content: space-between; padding: 4px 8px 10px; }
    .side__title { font-size: 11.5px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
    .side__empty { display: flex; gap: 8px; align-items: center; color: var(--muted); padding: 12px; font-size: 13px; }
    .phase { margin-bottom: 4px; }
    .phase__head { display: grid; grid-template-columns: 14px 16px 1fr auto; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border: 0; border-radius: 10px; background: transparent; color: var(--text-2); font-size: 12.5px; font-weight: 600; text-align: left; line-height: 1.3; transition: background var(--t-fast) var(--ease-hover), color var(--t-fast); }
    .phase__head:hover { background: var(--glass-bg-strong); color: var(--text); }
    .phase--active .phase__head { color: var(--text); }
    .chev { width: 12px; height: 12px; color: var(--faint); transition: transform var(--t-fast) var(--ease-hover); }
    .chev--open { transform: rotate(90deg); }
    .phase__num { font-family: var(--mono); font-size: 11px; color: var(--faint); }
    .phase__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .phase__count { font-family: var(--mono); font-size: 11px; color: var(--faint); font-variant-numeric: tabular-nums; }
    .phase__count--done { color: var(--success); }
    .lessons { list-style: none; margin: 2px 0 6px 14px; padding: 0 0 0 6px; border-left: 1px solid var(--border); animation: side-in var(--t) var(--ease-sheet) both; }
    .lesson { position: relative; display: grid; grid-template-columns: 16px 20px 1fr; align-items: center; gap: 8px; height: 36px; padding: 0 8px 0 10px; margin-left: -7px; border-radius: 10px; color: var(--text-2); font-size: 13px; line-height: 1.3; transition: background var(--t-fast) var(--ease-hover), color var(--t-fast), transform var(--t-fast) var(--ease-hover); }
    .lesson:hover { background: var(--glass-bg-strong); color: var(--text); text-decoration: none; }
    .lesson:active { transform: scale(0.99); }
    .lesson--current { background: var(--accent-soft); color: var(--text); font-weight: 500; box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent) inset; }
    .lesson--current::before { content: ''; position: absolute; left: -1px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: var(--accent); }
    .lesson--soon { color: var(--faint); }
    .lesson__mark { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--success); }
    .lesson__mark svg { width: 14px; height: 14px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--border-strong); }
    .dot--started { background: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
    .dot--soon { background: transparent; border: 1.5px solid var(--faint); width: 7px; height: 7px; }
    .lesson__num { font-family: var(--mono); font-size: 11.5px; color: var(--muted); }
    .lesson__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lesson--passed .lesson__title { color: var(--text-2); }
    .phase--dev .lessons { border-left-color: transparent; margin-top: 8px; }
    .legend { display: flex; align-items: center; gap: 8px; margin: 14px 0 0; padding: 0 10px; font-size: 11.5px; color: var(--faint); }
  `,
})
export class Sidebar {
  readonly open = input<boolean>(true);
  protected readonly store = inject(CourseStore);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly activeId = computed(() => this.store.activeLesson()?.id);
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

  private static readManual(): Record<number, boolean> {
    try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<number, boolean>; } catch { return {}; }
  }
}
