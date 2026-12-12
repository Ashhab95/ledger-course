import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

export interface Settings {
  theme: 'dark' | 'light' | 'system';
  readingSize: number;
  codeSize: number;
  readingFont: 'sans' | 'serif' | 'dyslexic';
  lineHeight: number;
  columnWidth: number;
  reduceMotion: boolean;
  ideFontSize: number;
  ideFollowsTheme: boolean;
  ideOpenByDefault: boolean;
  solutionsExpanded: boolean;
}
export interface Range { min: number; max: number; step: number }
export type NumericSetting = 'readingSize' | 'codeSize' | 'lineHeight' | 'columnWidth' | 'ideFontSize';

// Mirrors course/server/src/settings.ts; the server's copy wins as soon as it answers.
export const DEFAULTS: Settings = { theme: 'dark', readingSize: 18, codeSize: 15, readingFont: 'sans', lineHeight: 1.6, columnWidth: 1100, reduceMotion: false, ideFontSize: 14, ideFollowsTheme: true, ideOpenByDefault: true, solutionsExpanded: false };
export const RANGES: Record<NumericSetting, Range> = {
  readingSize: { min: 14, max: 26, step: 1 },
  codeSize: { min: 12, max: 22, step: 1 },
  lineHeight: { min: 1.3, max: 2, step: 0.05 },
  columnWidth: { min: 640, max: 1400, step: 20 },
  ideFontSize: { min: 11, max: 22, step: 1 },
};
const CACHE = 'ledger-course.settings';

/**
 * Reader settings: applied instantly as CSS custom properties / data attributes on <html>, cached in localStorage (read
 * by the inline script in index.html before first paint) and persisted by the helper server in .course-state/settings.json.
 */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly api = inject(ApiService);
  readonly settings = signal<Settings>(SettingsService.cached());
  readonly defaults = signal<Settings>(DEFAULTS);
  readonly ranges = signal<Record<NumericSetting, Range>>(RANGES);
  /** A `?theme=light|dark` query parameter overrides the theme for this page load only (screenshots, render-check). */
  private readonly override = SettingsService.queryTheme();
  private readonly systemLight = signal<boolean>(typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches);
  readonly theme = computed<'dark' | 'light'>(() => {
    const pref = this.override ?? this.settings().theme;
    return pref === 'system' ? (this.systemLight() ? 'light' : 'dark') : pref;
  });
  readonly loaded = signal(false);
  readonly saveError = signal<string | undefined>(undefined);
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private lastIdeTheme: string | undefined;

  constructor() {
    if (typeof matchMedia === 'function') {
      matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => this.systemLight.set(e.matches));
    }
    effect(() => this.apply(this.settings(), this.theme()));
    // keep the embedded VS Code in the same colour scheme (when the reader wants that)
    effect(() => {
      const t = this.theme();
      if (!this.loaded() || !this.settings().ideFollowsTheme || this.lastIdeTheme === t) return;
      this.lastIdeTheme = t;
      this.api.ideTheme(t).catch(() => { this.lastIdeTheme = undefined; });
    });
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const r = await this.api.settings();
      this.defaults.set(r.defaults);
      this.ranges.set(r.ranges);
      this.settings.set({ ...DEFAULTS, ...r.settings });
      this.cache();
    } catch { /* the cached copy keeps working offline */ }
    this.loaded.set(true);
  }

  update(patch: Partial<Settings>): void {
    this.settings.update((s) => ({ ...s, ...patch }));
    this.cache();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), 200);
  }

  /** Header toggle: dark → light → match system → dark. */
  cycleTheme(): void {
    const order: Settings['theme'][] = ['dark', 'light', 'system'];
    this.update({ theme: order[(order.indexOf(this.settings().theme) + 1) % order.length] });
  }

  async reset(): Promise<void> {
    clearTimeout(this.saveTimer);
    try {
      const r = await this.api.settingsReset();
      this.settings.set({ ...DEFAULTS, ...r.settings });
      this.saveError.set(undefined);
    } catch {
      this.settings.set({ ...this.defaults() });
      this.saveError.set('Could not reach the helper server; the reset is only cached in this browser.');
    }
    this.cache();
  }

  private async save(): Promise<void> {
    try {
      const r = await this.api.settingsSave(this.settings());
      this.saveError.set(undefined);
      // the server clamps and snaps values; adopt its answer only if nothing changed meanwhile
      if (JSON.stringify(r.settings) !== JSON.stringify(this.settings()) && !this.saveTimer) this.settings.set({ ...DEFAULTS, ...r.settings });
    } catch {
      this.saveError.set('Could not save to the helper server; the change is only cached in this browser.');
    }
  }

  private cache(): void {
    try { localStorage.setItem(CACHE, JSON.stringify(this.settings())); } catch { /* private mode */ }
  }

  private apply(s: Settings, theme: 'dark' | 'light'): void {
    const root = document.documentElement;
    root.dataset['theme'] = theme;
    root.dataset['themePref'] = this.override ?? s.theme;
    if (s.reduceMotion) root.dataset['motion'] = 'reduce'; else delete root.dataset['motion'];
    if (s.readingFont === 'sans') delete root.dataset['readingFont']; else root.dataset['readingFont'] = s.readingFont;
    root.style.setProperty('--reading-size', `${s.readingSize}px`);
    root.style.setProperty('--code-size', `${s.codeSize}px`);
    root.style.setProperty('--reading-lh', String(s.lineHeight));
    root.style.setProperty('--reading-col', `${s.columnWidth}px`);
  }

  private static cached(): Settings {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE) ?? '{}') as Partial<Settings>;
      return { ...DEFAULTS, ...raw };
    } catch { return { ...DEFAULTS }; }
  }

  private static queryTheme(): 'dark' | 'light' | undefined {
    try {
      const q = new URLSearchParams(window.location.search).get('theme');
      return q === 'light' || q === 'dark' ? q : undefined;
    } catch { return undefined; }
  }
}

/** Dyslexia-friendly faces to look for on this machine, best first; nothing is bundled. */
export const DYSLEXIC_FACES = ['OpenDyslexic', 'OpenDyslexic3', 'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', 'Lexend', 'Verdana', 'Trebuchet MS'];

/** Which of `faces` are installed (canvas width test against two generic fallbacks). */
export function installedFaces(faces: string[]): string[] {
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return [];
    const sample = 'mmmmmmmmmmlliWQ@ 0123456789';
    const width = (font: string) => { ctx.font = `72px ${font}`; return ctx.measureText(sample).width; };
    const mono = width('monospace'), serif = width('serif');
    return faces.filter((f) => width(`"${f}", monospace`) !== mono || width(`"${f}", serif`) !== serif);
  } catch { return []; }
}
