import { Component, ElementRef, afterRenderEffect, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CourseStore } from '../core/course.store';
import { SettingsService } from '../core/settings.service';
import { ShortcutsService } from '../core/shortcuts.service';

/** Slim primary navigation rail (docs-site layout): brand, Course, Lessons, Settings; shortcuts and the theme toggle at the bottom. */
@Component({
  selector: 'app-rail',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="rail" aria-label="Primary">
      <span class="rail__indicator" aria-hidden="true" [style.transform]="'translateY(' + indicatorY() + 'px)'" [style.opacity]="indicatorY() < 0 ? 0 : 1"></span>
      <a routerLink="/" class="brand" aria-label="Ledger course home" title="Ledger course">
        <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="7" fill="var(--accent)"/><path d="M11 8v16h11" fill="none" stroke="var(--accent-ink)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </a>
      <span class="progress-note" title="Lessons passed">{{ store.passedCount() }}/{{ store.totalCount() }}</span>

      <a class="item" routerLink="/" routerLinkActive="item--active" [routerLinkActiveOptions]="{ exact: true }">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/></svg>
        <span>Course</span>
      </a>
      <button class="item" type="button" [class.item--active]="onLesson()" (click)="store.toggleSidebar()" [attr.aria-expanded]="store.sidebarOpen()" aria-controls="curriculum" title="Show or hide the lesson list (⌘⇧S)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h8.5L19 7v13.5H7z"/><path d="M15 3.5V7.5h4M10 12h6M10 15.5h6"/></svg>
        <span>Lessons</span>
      </button>
      <a class="item" routerLink="/settings" routerLinkActive="item--active">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h9M18 7h1M5 12h2M11 12h8M5 17h7M16 17h3"/><circle cx="16" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="14" cy="17" r="2"/></svg>
        <span>Settings</span>
      </a>

      <span class="grow"></span>

      <button class="item item--small" type="button" (click)="shortcuts.dispatch('help')" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h1M11.5 10.5h1M16 10.5h1M8 14h8"/></svg>
      </button>
      <button class="item item--small theme" type="button" (click)="settings.cycleTheme()" [attr.aria-label]="'Theme: ' + themeLabel() + '. Click to switch.'" [title]="'Theme: ' + themeLabel() + ' — click to switch (dark → light → match system)'">
        @switch (settings.settings().theme) {
          @case ('light') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg> }
          @case ('system') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/></svg> }
          @default { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg> }
        }
        <span>{{ themeLabel() }}</span>
      </button>
    </nav>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .rail { display: flex; flex-direction: column; align-items: stretch; gap: 2px; width: var(--rail-w); height: 100%; padding: 18px 0 12px; border-right: 1px solid var(--border); background: var(--bg); }
    .brand { align-self: center; display: block; width: 34px; height: 34px; border-radius: 9px; }
    .brand svg { display: block; width: 100%; height: 100%; }
    .progress-note { align-self: center; margin: 8px 0 14px; padding: 1px 8px; border: 1px solid var(--border-strong); border-radius: var(--radius-xs); font-size: 11.5px; font-variant-numeric: tabular-nums; color: var(--muted); }
    .item { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px; border: 0; background: transparent; color: var(--muted); font-size: 12.5px; font-weight: 500; text-decoration: none; transition: transform var(--t-fast) var(--ease); }
    .item svg { width: 22px; height: 22px; }
    .item:hover { color: var(--text); text-decoration: none; }
    .item:active { transform: scale(0.97); }
    .item--active { color: var(--text); }
    /* one indicator bar that slides to the active item (transform only) */
    .rail { position: relative; }
    .rail__indicator { position: absolute; left: 0; top: 0; width: 2px; height: 44px; background: var(--accent); transition: transform var(--t-slow) var(--ease-sheet), opacity var(--t-fast); pointer-events: none; }
    .item--small { padding: 9px 4px; font-size: 11px; gap: 3px; }
    .item--small svg { width: 20px; height: 20px; }
    .grow { flex: 1; }
    @media (min-width: 2200px) { .item { font-size: 14px; } .item svg { width: 24px; height: 24px; } .item--small { font-size: 12.5px; } }
    @media (max-height: 620px) { .item { padding: 8px 4px; } .progress-note { margin-bottom: 6px; } }
  `,
})
export class Rail {
  protected readonly store = inject(CourseStore);
  protected readonly settings = inject(SettingsService);
  protected readonly shortcuts = inject(ShortcutsService);
  protected readonly onLesson = computed(() => !!this.store.activeLesson());
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly url = toSignal(inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => (e as NavigationEnd).urlAfterRedirects)), { initialValue: '' });
  protected readonly indicatorY = signal(-1);

  constructor() {
    // after every render that follows a navigation, slide the bar to the active item's vertical centre
    afterRenderEffect(() => {
      this.url(); this.onLesson();
      const active = this.host.querySelector<HTMLElement>('.item--active');
      this.indicatorY.set(active ? active.offsetTop + (active.offsetHeight - 44) / 2 : -1);
    });
  }
  protected readonly themeLabel = computed(() => ({ dark: 'Dark', light: 'Light', system: 'Auto' })[this.settings.settings().theme]);
}
