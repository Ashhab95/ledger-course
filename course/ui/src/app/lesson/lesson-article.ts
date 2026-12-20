import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import type { Lesson } from '../core/api.service';
import { ShortcutsService } from '../core/shortcuts.service';
import { ToastService } from '../core/toast.service';
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor, reanchor, resolveAll } from '../highlights/anchoring';
import { type Segment, blocksOf, mark, motionOff, segmentsOf, unmarkAll } from '../highlights/dom';
import { HighlightsService } from '../highlights/highlights.service';

interface Popover {
  /** Viewport position of the popover's anchor point (centre x, top/bottom y of the selection or mark). */
  x: number; top: number; bottom: number;
  /** New selection (segments) or an existing highlight (id). */
  segments?: Segment[]; id?: string;
  text: string;
  editingNote: boolean;
}

/**
 * Server-rendered lesson HTML (marked + shiki + diagram kit) with copy buttons, in-page anchors, animated "Your turn"
 * disclosures and manual highlighting: select text → popover (four colours, Add note, Copy); click a highlight → change
 * colour, edit the note, remove. Highlights are re-applied as <mark> elements every time the HTML or the list changes.
 */
@Component({
  selector: 'app-lesson-article',
  template: `
    <div #body class="lesson-body" [class.is-highlighter]="hl.mode()" [innerHTML]="html()" (click)="onClick($event)" (mouseup)="onSelectionEnd()" (keyup)="onKeyup($event)"></div>
    @if (pop(); as p) {
      <div class="hl-pop" animate.enter="hl-pop--in" animate.leave="hl-pop--out" role="dialog" [attr.aria-label]="p.id ? 'Edit highlight' : 'Highlight selection'" [style.left.px]="popLeft(p)" [style.top.px]="popTop(p)" [class.hl-pop--below]="popBelow(p)" (mousedown)="keepSelection($event)" (keydown.escape)="close()">
        <div class="hl-pop__row">
          @for (c of colors; track c) {
            <button type="button" class="swatch swatch--{{ c }}" [class.swatch--current]="currentColor(p) === c" (click)="choose(c)" [attr.aria-label]="(p.id ? 'Change to ' : 'Highlight ') + c" [title]="(p.id ? 'Change to ' : 'Highlight ') + c"></button>
          }
          <span class="hl-pop__sep" aria-hidden="true"></span>
          <button type="button" class="hl-pop__btn" (click)="startNote()">{{ noteOf(p) ? 'Edit note' : 'Add note' }}</button>
          <button type="button" class="hl-pop__btn" (click)="copy(p)">Copy</button>
          @if (p.id) { <button type="button" class="hl-pop__btn hl-pop__btn--danger" (click)="remove(p.id)">Remove</button> }
        </div>
        @if (p.editingNote) {
          <div class="hl-pop__note">
            <label class="visually-hidden" for="hl-note">Note for this highlight</label>
            <textarea id="hl-note" #note rows="3" placeholder="Your note…" [value]="noteOf(p)" (keydown.meta.enter)="saveNote(note.value)" (keydown.control.enter)="saveNote(note.value)"></textarea>
            <div class="hl-pop__row hl-pop__row--end">
              <button type="button" class="hl-pop__btn" (click)="close()">Cancel</button>
              <button type="button" class="hl-pop__btn hl-pop__btn--primary" (click)="saveNote(note.value)">Save note</button>
            </div>
          </div>
        } @else if (p.id && noteOf(p)) {
          <p class="hl-pop__text">{{ noteOf(p) }}</p>
        }
      </div>
    }
  `,
  host: { '(document:mousedown)': 'onDocDown($event)', '(window:resize)': 'close()' },
  styles: `
    :host { display: block; }
    .hl-pop { position: fixed; z-index: 70; transform: translate(-50%, calc(-100% - 10px)); min-width: 250px; max-width: min(420px, calc(100vw - 24px)); padding: 8px; border: 1px solid var(--border-strong); border-radius: var(--radius); background: var(--bg); box-shadow: var(--shadow-pop); font-family: var(--sans); font-size: 13.5px; }
    .hl-pop--below { transform: translate(-50%, 10px); }
    .hl-pop--in { animation: hl-in var(--t) var(--ease) both; }
    .hl-pop--out { animation: hl-out 150ms ease-in both; }
    @keyframes hl-in { from { opacity: 0; scale: 0.96; } }
    @keyframes hl-out { to { opacity: 0; scale: 0.97; } }
    .hl-pop__row { display: flex; align-items: center; gap: 6px; }
    .hl-pop__row--end { justify-content: flex-end; margin-top: 6px; }
    .hl-pop__sep { width: 1px; height: 20px; margin: 0 2px; background: var(--border); }
    .swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--bg); outline: 1px solid var(--border-strong); background: var(--sw); transition: transform var(--t-fast) var(--ease); }
    .swatch:hover { transform: scale(1.12); }
    .swatch:active { transform: scale(0.95); }
    .swatch--current { outline: 2px solid var(--text); }
    .swatch--yellow { --sw: var(--hl-yellow-dot); } .swatch--green { --sw: var(--hl-green-dot); } .swatch--blue { --sw: var(--hl-blue-dot); } .swatch--pink { --sw: var(--hl-pink-dot); }
    .hl-pop__btn { height: 28px; padding: 0 10px; border: 0; border-radius: var(--pill); background: transparent; color: var(--text-2); font-size: 13px; font-weight: 500; white-space: nowrap; }
    .hl-pop__btn:hover { background: var(--fill); color: var(--text); }
    .hl-pop__btn--danger { color: var(--danger); }
    .hl-pop__btn--primary { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .hl-pop__btn--primary:hover { background: var(--accent); color: var(--accent-ink); opacity: 0.9; }
    .hl-pop__note { margin-top: 8px; }
    textarea { display: block; width: 100%; min-width: 300px; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); color: var(--text); font: inherit; line-height: 1.45; resize: vertical; }
    .hl-pop__text { margin: 8px 4px 2px; max-width: 380px; color: var(--text-2); line-height: 1.45; white-space: pre-wrap; }
    @media (min-width: 2200px) { .hl-pop { font-size: 15px; } .hl-pop__btn { font-size: 14.5px; height: 32px; } .swatch { width: 30px; height: 30px; } }
  `,
})
export class LessonArticle {
  readonly lesson = input.required<Lesson>();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  protected readonly hl = inject(HighlightsService);
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  protected readonly colors = HIGHLIGHT_COLORS;
  protected readonly pop = signal<Popover | undefined>(undefined);
  /** A scroll that was already under way when the popover opened (smooth scrolling) must not dismiss it. */
  private openedAt = 0;

  protected readonly html = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(this.lesson().html));

  constructor() {
    // (re)apply the highlights whenever the lesson HTML was rendered or the list changed
    afterRenderEffect(() => { this.html(); const list = this.hl.list(); const lesson = this.hl.lesson(); if (lesson === this.lesson().id) this.paint(list); });
    // the popover is positioned against the viewport: scrolling the lesson dismisses it instead of leaving it adrift
    const onScroll = (e: Event) => { if (this.pop() && performance.now() - this.openedAt > 400 && !(e.target as HTMLElement | null)?.closest?.('.hl-pop')) this.pop.set(undefined); };
    effect(() => { if (this.pop()) this.openedAt = performance.now(); });
    document.addEventListener('scroll', onScroll, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('scroll', onScroll, true));
    inject(ShortcutsService).actions$.pipe(takeUntilDestroyed()).subscribe((a) => {
      if (a === 'highlight') this.highlightSelection();
      else if (a === 'escape') this.close();
    });
  }

  private root(): HTMLElement { return this.body().nativeElement; }
  private texts(blocks = blocksOf(this.root())): string[] { return blocks.map((b) => b.textContent ?? ''); }

  /** Locate every highlight in the current text and wrap it; quotes that are gone stay in the list as orphans. */
  private paint(list: Highlight[]): void {
    const root = this.root();
    unmarkAll(root);
    const blocks = blocksOf(root);
    if (!blocks.length) { this.hl.resolved.set([]); return; }
    const texts = this.texts(blocks);
    const resolved = resolveAll(texts, list);
    // later highlights first, so earlier offsets in the same block stay valid while text nodes are split
    for (const r of [...resolved].filter((x) => x.at).sort((a, b) => b.at!.block - a.at!.block || b.at!.start - a.at!.start)) {
      mark(blocks[r.at!.block], r.at!, r.highlight.id, r.highlight.color, !!r.highlight.note);
    }
    this.hl.resolved.set(resolved);
    // the text moved or was edited: store the fresh anchors so the next load is exact again
    if (resolved.some((r) => r.at && !r.at.exact)) this.hl.reanchored(resolved.map((r) => (r.at && !r.at.exact ? reanchor(texts, r.highlight, r.at) : r.highlight)));
  }

  private currentSelection(): { range: Range; segments: Segment[]; text: string } | undefined {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return undefined;
    const range = sel.getRangeAt(0);
    if (!this.root().contains(range.commonAncestorContainer) && !range.intersectsNode(this.root())) return undefined;
    // offsets are computed against the text WITHOUT marks changing anything: marks only wrap text nodes
    const segments = segmentsOf(blocksOf(this.root()), range);
    return segments.length ? { range, segments, text: sel.toString() } : undefined;
  }

  onKeyup(ev: KeyboardEvent): void { if (ev.shiftKey || ev.key === 'Shift') this.onSelectionEnd(); }

  onSelectionEnd(): void {
    // let the browser finish updating the selection first
    setTimeout(() => {
      const s = this.currentSelection();
      if (!s) return;
      if (this.hl.mode()) { this.create(s.segments); return; }
      const rect = s.range.getBoundingClientRect();
      this.pop.set({ x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom, segments: s.segments, text: s.text, editingNote: false });
    }, 0);
  }

  /** ⌥H: highlight the current selection with the last-used colour. */
  highlightSelection(): void {
    const s = this.currentSelection();
    if (s) this.create(s.segments);
  }

  private create(segments: Segment[], color?: HighlightColor, note?: string): string | undefined {
    const made = this.hl.add(this.texts(), segments, color, note);
    window.getSelection()?.removeAllRanges();
    this.pop.set(undefined);
    return made[0]?.id;
  }

  protected currentColor(p: Popover): HighlightColor | undefined {
    return p.id ? this.hl.list().find((h) => h.id === p.id)?.color : undefined;
  }
  protected noteOf(p: Popover): string { return p.id ? this.hl.list().find((h) => h.id === p.id)?.note ?? '' : ''; }

  choose(c: HighlightColor): void {
    const p = this.pop();
    if (!p) return;
    if (p.id) { this.hl.update(p.id, { color: c }); this.pop.set(undefined); }
    else if (p.segments) this.create(p.segments, c);
  }

  startNote(): void {
    const p = this.pop();
    if (!p) return;
    let id = p.id;
    if (!id && p.segments) {
      // a note needs a highlight to hang on: create it with the current colour, then edit
      id = this.hl.add(this.texts(), p.segments)[0]?.id;
      window.getSelection()?.removeAllRanges();
    }
    this.pop.set({ ...p, id, segments: undefined, editingNote: true });
    setTimeout(() => document.getElementById('hl-note')?.focus(), 30);
  }

  saveNote(text: string): void {
    const p = this.pop();
    if (p?.id) this.hl.update(p.id, { note: text });
    this.pop.set(undefined);
  }

  remove(id: string): void { this.hl.remove(id); this.pop.set(undefined); }

  async copy(p: Popover): Promise<void> {
    try { await navigator.clipboard.writeText(p.text); this.toasts.show('Copied'); } catch { this.toasts.error('Clipboard access was blocked by the browser.'); }
    this.pop.set(undefined);
  }

  close(): void { if (this.pop()) this.pop.set(undefined); }
  keepSelection(ev: MouseEvent): void { if ((ev.target as HTMLElement).tagName !== 'TEXTAREA') ev.preventDefault(); }
  onDocDown(ev: MouseEvent): void {
    const t = ev.target as HTMLElement | null;
    if (this.pop() && t && !t.closest('.hl-pop')) this.pop.set(undefined);
  }

  protected popBelow(p: Popover): boolean { return p.top < (p.editingNote ? 230 : 110); }
  protected popTop(p: Popover): number { return this.popBelow(p) ? p.bottom : p.top; }
  protected popLeft(p: Popover): number { return Math.min(window.innerWidth - 220, Math.max(220, p.x)); }

  /** Scroll a highlight into view and flash it (used by the "Highlights & notes" list). */
  jumpTo(id: string): void {
    const el = this.root().querySelector<HTMLElement>(`mark.hl[data-hl="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: motionOff() ? 'instant' : 'smooth' });
    this.root().querySelectorAll(`mark.hl[data-hl="${id}"]`).forEach((m) => { m.classList.remove('hl--flash'); void (m as HTMLElement).offsetWidth; m.classList.add('hl--flash'); });
  }

  async onClick(ev: MouseEvent): Promise<void> {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const copy = target.closest<HTMLButtonElement>('.code-copy');
    if (copy) {
      // the rendered lines have their indentation and alignment moved into CSS, so copy the original source the server kept
      const block = copy.closest<HTMLElement>('.code-block');
      try {
        await navigator.clipboard.writeText(block?.dataset['code'] ?? block?.querySelector('pre')?.textContent ?? '');
        copy.textContent = 'Copied';
        copy.classList.add('is-copied');
        setTimeout(() => { copy.textContent = 'Copy'; copy.classList.remove('is-copied'); }, 1600);
      } catch {
        this.toasts.error('Clipboard access was blocked by the browser.');
      }
      return;
    }
    // links to another lesson (the "Parked for later" list) navigate inside the app
    const toLesson = target.closest<HTMLAnchorElement>('a[data-lesson]');
    if (toLesson && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
      ev.preventDefault();
      void this.router.navigate(['/lesson', toLesson.dataset['lesson']]);
      return;
    }
    // closing a "Your turn" solution eases out before the <details> actually closes
    const summary = target.closest<HTMLElement>('details.solution > summary');
    if (summary) {
      const details = summary.parentElement as HTMLDetailsElement;
      if (details.open && !motionOff()) {
        ev.preventDefault();
        details.classList.add('is-closing');
        setTimeout(() => { details.open = false; details.classList.remove('is-closing'); }, 170);
      }
      return;
    }
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor) {
      ev.preventDefault();
      const id = decodeURIComponent(anchor.getAttribute('href')!.slice(1));
      const el = document.getElementById(id);
      el?.scrollIntoView({ block: 'start' });
      if (el) history.replaceState(null, '', `#${id}`);
      return;
    }
    // click on an existing highlight (and no fresh selection): edit it
    const m = target.closest<HTMLElement>('mark.hl');
    if (m?.dataset['hl'] && window.getSelection()?.isCollapsed !== false) {
      const id = m.dataset['hl'];
      const rect = m.getBoundingClientRect();
      const h = this.hl.list().find((x) => x.id === id);
      this.pop.set({ x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom, id, text: h?.quote ?? m.textContent ?? '', editingNote: false });
    }
  }
}
