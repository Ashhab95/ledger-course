import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../core/course.store';
import { ShortcutsService } from '../core/shortcuts.service';

@Component({
  selector: 'app-top-bar',
  imports: [RouterLink],
  template: `
    <header class="bar glass">
      <button class="btn btn--ghost btn--icon" type="button" (click)="store.toggleSidebar()" [attr.aria-expanded]="store.sidebarOpen()" aria-label="Toggle curriculum sidebar" title="Toggle sidebar (⌘⇧S)">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>
      </button>
      <a routerLink="/" class="brand" aria-label="Ledger course home">
        <span class="brand__mark"></span>
        <span class="brand__name">Ledger</span>
      </a>
      <nav class="crumbs" aria-label="Breadcrumb">
        <a routerLink="/">Course</a>
        @if (active(); as l) {
          <span class="crumbs__sep">/</span>
          <span class="crumbs__phase">Phase {{ l.phase }}</span>
          <span class="crumbs__sep">/</span>
          <span class="crumbs__current" aria-current="page"><span class="crumbs__num">{{ l.id }}</span> {{ l.title }}</span>
        }
      </nav>
      <div class="grow"></div>
      <div class="progress-pill" title="Lessons passed">
        <div class="progress progress--inline"><span [style.--p]="store.percent() / 100"></span></div>
        <span class="progress-pill__text">{{ store.passedCount() }}<span class="muted">/{{ store.totalCount() }}</span> · {{ store.percent() }}%</span>
      </div>
      @if (active(); as l) {
        <div class="nav" role="group" aria-label="Lesson navigation">
          <a class="btn btn--ghost btn--icon" [routerLink]="l.prev ? ['/lesson', l.prev.id] : null" [class.is-disabled]="!l.prev" [attr.aria-disabled]="!l.prev" [attr.title]="l.prev ? 'Previous: ' + l.prev.title : 'No previous lesson'" aria-label="Previous lesson">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>
          </a>
          <a class="btn btn--ghost btn--icon" [routerLink]="l.next ? ['/lesson', l.next.id] : null" [class.is-disabled]="!l.next" [attr.aria-disabled]="!l.next" [attr.title]="l.next ? 'Next: ' + l.next.title + ' (⌘⇧→)' : 'Last lesson'" aria-label="Next lesson">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3 5 5-5 5"/></svg>
          </a>
        </div>
      }
      <button class="btn btn--ghost btn--icon" type="button" (click)="shortcuts.dispatch('help')" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><path d="M4 7h1M7.5 7h1M11 7h1M4.5 10h7"/></svg>
      </button>
    </header>
  `,
  styles: `
    :host { display: block; }
    .bar {
      display: flex; align-items: center; gap: 8px; height: var(--topbar-h); padding: 0 12px 0 10px;
      border-width: 0 0 1px 0; border-radius: 0; box-shadow: 0 1px 0 rgba(255,255,255,0.03) inset, 0 8px 30px rgba(0,0,0,0.18);
    }
    .bar::before { border-radius: 0; }
    .brand { display: inline-flex; align-items: center; gap: 8px; padding: 4px 8px 4px 4px; border-radius: 6px; color: var(--text); font-weight: 650; letter-spacing: -0.01em; }
    .brand:hover { text-decoration: none; background: var(--surface-2); }
    .brand__mark { width: 18px; height: 18px; border-radius: 6px; background: var(--gradient); box-shadow: 0 0 0 1px rgba(255,255,255,0.18) inset, 0 2px 8px color-mix(in srgb, var(--accent) 40%, transparent); }
    .crumbs { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 13px; color: var(--muted); margin-left: 4px; }
    .crumbs a { color: var(--muted); }
    .crumbs a:hover { color: var(--text); text-decoration: none; }
    .crumbs__sep { color: var(--faint); }
    .crumbs__phase { white-space: nowrap; }
    .crumbs__current { color: var(--text); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 46vw; }
    .crumbs__num { font-family: var(--mono); font-size: 12px; color: var(--accent); margin-right: 2px; }
    .grow { flex: 1; }
    .progress-pill { display: flex; align-items: center; gap: 10px; padding: 0 12px; height: 30px; border-radius: 999px; border: 1px solid var(--glass-border); background: var(--glass-bg-strong); font-size: 12.5px; font-weight: 500; font-variant-numeric: tabular-nums; }
    .progress--inline { width: 72px; }
    .muted { color: var(--muted); font-weight: 400; }
    .nav { display: flex; gap: 2px; margin-left: 4px; }
    .is-disabled { opacity: 0.35; pointer-events: none; }
    @media (max-width: 1100px) { .crumbs__phase, .crumbs__phase + .crumbs__sep { display: none; } .progress-pill__text .muted { display: none; } }
    @media (max-width: 900px) { .progress--inline { display: none; } .crumbs__current { max-width: 30vw; } }
  `,
})
export class TopBar {
  protected readonly store = inject(CourseStore);
  protected readonly shortcuts = inject(ShortcutsService);
  protected readonly active = computed(() => this.store.activeLesson());
}
