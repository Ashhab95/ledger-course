import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { CourseStore } from './core/course.store';
import { ShortcutsService } from './core/shortcuts.service';
import { ThemeService } from './core/theme.service';
import { TopBar } from './shell/top-bar';
import { Sidebar } from './shell/sidebar';
import { ShortcutsOverlay } from './shell/shortcuts-overlay';
import { Toasts } from './shell/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TopBar, Sidebar, ShortcutsOverlay, Toasts],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class App implements OnInit {
  protected readonly store = inject(CourseStore);
  protected readonly shortcuts = inject(ShortcutsService);
  private readonly router = inject(Router);
  // instantiate early so the theme attribute is applied
  private readonly theme = inject(ThemeService);

  ngOnInit(): void {
    void this.store.refresh();
    this.store.watchSetup();
    this.store.watchIde();
  }

  onKeydown(ev: KeyboardEvent): void {
    const action = this.shortcuts.match(ev);
    if (!action) return;
    if (action === 'toggle-sidebar') { ev.preventDefault(); this.store.toggleSidebar(); return; }
    if (action === 'next' || action === 'prev') {
      const l = this.store.activeLesson();
      const target = action === 'next' ? l?.next : l?.prev;
      ev.preventDefault();
      if (target) void this.router.navigate(['/lesson', target.id]);
      return;
    }
    if (action !== 'escape') ev.preventDefault();
    this.shortcuts.dispatch(action);
  }
}
