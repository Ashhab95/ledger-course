import { Injectable, effect, signal } from '@angular/core';

export type Theme = 'dark' | 'light';
const KEY = 'ledger-course.theme';

/** Dark by default, honours prefers-color-scheme when the learner has not chosen, persisted in localStorage. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(ThemeService.initial());

  constructor() {
    effect(() => {
      const t = this.theme();
      document.documentElement.dataset['theme'] = t;
      try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
    });
    try {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener('change', (e) => {
        if (!localStorage.getItem(KEY + '.explicit')) this.theme.set(e.matches ? 'light' : 'dark');
      });
    } catch { /* no matchMedia */ }
  }

  toggle(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
    try { localStorage.setItem(KEY + '.explicit', '1'); } catch { /* ignore */ }
  }

  set(t: Theme): void {
    this.theme.set(t);
    try { localStorage.setItem(KEY + '.explicit', '1'); } catch { /* ignore */ }
  }

  private static initial(): Theme {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored === 'dark' || stored === 'light') return stored;
      if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    } catch { /* ignore */ }
    return 'dark';
  }
}
