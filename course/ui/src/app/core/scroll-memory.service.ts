import { Injectable, inject } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';

/**
 * The app scrolls inside its own panes, so the browser cannot restore scroll positions on back/forward. Pages call
 * `track(key, el)` to remember where they are and `restore(key, el)` after rendering: the position comes back only when
 * the navigation was a history move (popstate); a normal link starts at the top.
 */
@Injectable({ providedIn: 'root' })
export class ScrollMemory {
  private popstate = false;
  private readonly positions = new Map<string, number>();

  constructor() {
    inject(Router).events.subscribe((e) => { if (e instanceof NavigationStart) this.popstate = e.navigationTrigger === 'popstate'; });
    try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem('ledger-course.scroll') ?? '{}') as Record<string, number>)) this.positions.set(k, v); } catch { /* ignore */ }
  }

  track(key: string, top: number): void {
    this.positions.set(key, top);
    try { sessionStorage.setItem('ledger-course.scroll', JSON.stringify(Object.fromEntries([...this.positions].slice(-60)))); } catch { /* ignore */ }
  }

  /** Scroll `el` to the remembered position after a back/forward move; returns true when it did. */
  restore(key: string, el: HTMLElement | undefined): boolean {
    const top = this.positions.get(key);
    if (!el || !this.popstate || top === undefined) return false;
    el.scrollTo({ top, behavior: 'instant' });
    return true;
  }
}
