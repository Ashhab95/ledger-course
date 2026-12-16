import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api.service';
import { SettingsService } from '../core/settings.service';
import { type Highlight, type HighlightColor, type Resolved, exportMarkdown, makeAnchor } from './anchoring';
import type { Segment } from './dom';

const MODE_KEY = 'ledger-course.highlighter-mode';
const cacheKey = (lesson: string) => `ledger-course.highlights.${lesson}`;
const newId = () => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * The open lesson's highlights and notes. The helper server keeps them in .course-state/highlights/<lesson>.json;
 * localStorage is a cache so they paint immediately and survive a moment without the server.
 */
@Injectable({ providedIn: 'root' })
export class HighlightsService {
  private readonly api = inject(ApiService);
  private readonly settings = inject(SettingsService);
  readonly lesson = signal<string | undefined>(undefined);
  readonly list = signal<Highlight[]>([]);
  /** Set by the lesson article after it has located every highlight in the rendered text (orphans have no `at`). */
  readonly resolved = signal<Resolved[]>([]);
  readonly orphans = computed(() => this.resolved().filter((r) => !r.at));
  /** Located highlights in reading order (block, then offset), not in the order they were made. */
  readonly inOrder = computed(() => this.resolved().filter((r) => r.at).sort((a, b) => a.at!.block - b.at!.block || a.at!.start - b.at!.start));
  /** Highlighter mode: every selection is highlighted at once with the current colour. */
  readonly mode = signal<boolean>(HighlightsService.readMode());
  private readonly picked = signal<HighlightColor | undefined>(undefined);
  /** The colour the next highlight gets: the last one used in this session, else the Settings default. */
  readonly color = computed<HighlightColor>(() => this.picked() ?? this.settings.settings().highlightColor);
  readonly saveError = signal<string | undefined>(undefined);
  private timer: ReturnType<typeof setTimeout> | undefined;

  async load(lesson: string): Promise<void> {
    await this.flush();
    this.lesson.set(lesson);
    this.resolved.set([]);
    let cached: Highlight[] = [];
    try { cached = JSON.parse(localStorage.getItem(cacheKey(lesson)) ?? '[]') as Highlight[]; } catch { /* ignore */ }
    this.list.set(Array.isArray(cached) ? cached : []);
    try {
      const r = await this.api.highlights(lesson);
      if (this.lesson() === lesson) { this.list.set(r.highlights); this.cache(); }
    } catch { /* keep the cached copy */ }
  }

  add(blocks: string[], segments: Segment[], color: HighlightColor = this.color(), note?: string): Highlight[] {
    const now = new Date().toISOString();
    const made = segments.map((s) => ({ id: newId(), color, createdAt: now, ...(note ? { note } : {}), ...makeAnchor(blocks, s.block, s.start, s.end) }));
    this.picked.set(color);
    this.commit([...this.list(), ...made]);
    return made;
  }

  update(id: string, patch: Partial<Pick<Highlight, 'color' | 'note'>>): void {
    if (patch.color) this.picked.set(patch.color);
    this.commit(this.list().map((h) => (h.id === id ? { ...h, ...patch, note: patch.note !== undefined ? patch.note.trim() || undefined : h.note, updatedAt: new Date().toISOString() } : h)));
  }

  remove(id: string): void { this.commit(this.list().filter((h) => h.id !== id)); }

  /** Replace the stored anchors after the text changed (no user-visible change, so no timestamp). */
  reanchored(list: Highlight[]): void { this.commit(list); }

  toggleMode(): void {
    this.mode.update((v) => !v);
    try { localStorage.setItem(MODE_KEY, String(this.mode())); } catch { /* ignore */ }
  }

  markdown(title: string): string { return exportMarkdown(title, this.resolved()); }

  private commit(list: Highlight[]): void {
    this.list.set(list);
    this.cache();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 300);
  }

  private cache(): void {
    const lesson = this.lesson();
    if (!lesson) return;
    try { if (this.list().length) localStorage.setItem(cacheKey(lesson), JSON.stringify(this.list())); else localStorage.removeItem(cacheKey(lesson)); } catch { /* ignore */ }
  }

  /** Write pending changes now (called before switching lessons). */
  async flush(): Promise<void> {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    const lesson = this.lesson();
    if (!lesson) return;
    try { await this.api.saveHighlights(lesson, this.list()); this.saveError.set(undefined); } catch { this.saveError.set('Could not save highlights to the helper server; they are cached in this browser.'); }
  }

  private static readMode(): boolean { try { return localStorage.getItem(MODE_KEY) === 'true'; } catch { return false; } }
}
