import { Injectable, effect, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

export type Theme = 'dark' | 'light';
const KEY = 'ledger-course.theme';

/**
 * The UI exposes ONE theme: pure-black OLED dark (DECISIONS.md D-P3-08). The light palette stays implemented for the
 * diagram kit's dual-palette render-check and is reachable only through the hidden `?theme=light` query parameter
 * (remembered for the browser session; `?theme=dark` clears it). There is no toggle in the chrome.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(ThemeService.initial());
  private readonly api = inject(ApiService);

  constructor() {
    effect(() => {
      const t = this.theme();
      document.documentElement.dataset['theme'] = t;
      // keep the embedded VS Code in the same colour scheme (best effort)
      this.api.ideTheme(t).catch(() => {});
    });
  }

  /** Programmatic switch (hidden flag); not exposed in the UI. */
  set(t: Theme): void {
    try { sessionStorage.setItem(KEY, t); } catch { /* ignore */ }
    this.theme.set(t);
  }

  private static initial(): Theme {
    try {
      const q = new URLSearchParams(window.location.search).get('theme');
      if (q === 'light' || q === 'dark') {
        sessionStorage.setItem(KEY, q);
        return q;
      }
      return sessionStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }
}
