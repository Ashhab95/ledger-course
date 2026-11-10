import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../core/course.store';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink],
  template: `
    <aside class="side glass scroll" [attr.aria-hidden]="!open()" [inert]="!open() ? true : null">
      <div class="side__head">
        <span class="side__title">Curriculum</span>
        <span class="chip">{{ store.passedCount() }} / {{ store.totalCount() }} passed</span>
      </div>
      @if (store.curriculum(); as cur) {
        @for (phase of cur.phases; track phase.id) {
          <section class="phase" [class.phase--active]="phase.id === activePhase()">
            <h3 class="phase__title"><span class="phase__num">{{ phase.id }}</span>{{ phase.title }}</h3>
            <ol class="lessons">
              @for (l of phase.lessons; track l.id) {
                <li>
                  <a class="lesson" [routerLink]="['/lesson', l.id]" (click)="onNavigate()" [class.lesson--current]="l.id === activeId()" [class.lesson--passed]="l.status === 'passed'" [class.lesson--unavailable]="!l.available" [attr.aria-current]="l.id === activeId() ? 'page' : null" [title]="l.available ? l.title : l.title + ' (content not written yet)'">
                    <span class="lesson__mark" aria-hidden="true">
                      @if (l.status === 'passed') {
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>
                      } @else if (l.status === 'started') {
                        <span class="dot dot--started"></span>
                      } @else {
                        <span class="dot"></span>
                      }
                    </span>
                    <span class="lesson__num">{{ l.id }}</span>
                    <span class="lesson__title">{{ l.title }}</span>
                    <span class="visually-hidden">{{ l.status === 'passed' ? ' (passed)' : l.status === 'started' ? ' (in progress)' : '' }}</span>
                  </a>
                </li>
              }
            </ol>
          </section>
        }
        @if (cur.sample) {
          <section class="phase phase--dev">
            <h3 class="phase__title"><span class="phase__num">•</span>Development</h3>
            <ol class="lessons"><li><a class="lesson" routerLink="/lesson/sample" [class.lesson--current]="activeId() === 'sample'"><span class="lesson__mark"><span class="dot"></span></span><span class="lesson__num">S</span><span class="lesson__title">Sample lesson (all callouts + diagrams)</span></a></li></ol>
          </section>
        }
      } @else {
        <div class="side__empty"><span class="spinner"></span> Loading curriculum…</div>
      }
    </aside>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .side { width: var(--sidebar-w); height: 100%; padding: 12px 10px 32px; border-width: 0 1px 0 0; border-radius: 0; box-shadow: none; background: rgba(255, 255, 255, 0.03); }
    .side::before { border-radius: 0; height: 160px; inset: 0 0 auto 0; }
    .side__head { display: flex; align-items: center; justify-content: space-between; padding: 4px 8px 12px; }
    .side__title { font-size: 11.5px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
    .side__empty { display: flex; gap: 8px; align-items: center; color: var(--muted); padding: 12px; font-size: 13px; }
    .phase { margin-bottom: 14px; }
    .phase__title { display: flex; gap: 8px; align-items: baseline; margin: 0 0 4px; padding: 6px 8px; font-size: 12.5px; font-weight: 600; color: var(--text-2); line-height: 1.35; }
    .phase--active .phase__title { color: var(--text); }
    .phase__num { font-family: var(--mono); font-size: 11px; color: var(--faint); flex: none; width: 12px; }
    .lessons { list-style: none; margin: 0; padding: 0 0 0 4px; border-left: 1px solid var(--border); margin-left: 13px; }
    .lesson { display: grid; grid-template-columns: 16px 20px 1fr; align-items: start; gap: 8px; padding: 6px 8px 6px 10px; margin-left: -5px; border-radius: 10px; color: var(--text-2); font-size: 13px; line-height: 1.4; transition: background var(--t-fast) var(--ease-hover), color var(--t-fast), transform var(--t-fast) var(--ease-hover); position: relative; }
    .lesson:hover { background: var(--glass-bg-strong); color: var(--text); text-decoration: none; }
    .lesson:active { transform: scale(0.99); }
    .lesson--current { background: var(--accent-soft); color: var(--text); font-weight: 500; box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent) inset; }
    .lesson--current::before { content: ''; position: absolute; left: -1px; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: var(--accent); }
    .lesson--unavailable { color: var(--faint); }
    .lesson--unavailable .lesson__title { font-style: italic; }
    .lesson__mark { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 19px; color: var(--success); }
    .lesson__mark svg { width: 14px; height: 14px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--border-strong); }
    .dot--started { background: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
    .lesson__num { font-family: var(--mono); font-size: 11.5px; color: var(--muted); padding-top: 1px; }
    .lesson--passed .lesson__title { color: var(--text-2); }
    .phase--dev .phase__title { color: var(--faint); }
  `,
})
export class Sidebar {
  readonly open = input<boolean>(true);
  protected readonly store = inject(CourseStore);
  protected readonly activeId = computed(() => this.store.activeLesson()?.id);
  protected readonly activePhase = computed(() => this.store.activeLesson()?.phase);

  /** On narrow viewports the sidebar is an overlay: close it after choosing a lesson. */
  onNavigate(): void {
    if (window.innerWidth <= 1180 && this.store.sidebarOpen()) this.store.toggleSidebar();
  }
}
