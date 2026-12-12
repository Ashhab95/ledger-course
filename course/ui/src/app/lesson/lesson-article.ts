import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import type { Lesson } from '../core/api.service';
import { ToastService } from '../core/toast.service';

/** Server-rendered lesson HTML (marked + shiki + diagram kit) with copy buttons and in-page anchors wired up. */
@Component({
  selector: 'app-lesson-article',
  template: `<div class="lesson-body" [innerHTML]="html()" (click)="onClick($event)"></div>`,
  host: { '(window:resize)': 'markScrollable()' },
  styles: `:host { display: block; }`,
})
export class LessonArticle {
  readonly lesson = input.required<Lesson>();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toasts = inject(ToastService);

  protected readonly html = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(this.lesson().html));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // after each render of new lesson HTML, flag code blocks that scroll sideways (right-edge fade + hint)
    afterRenderEffect(() => { this.html(); this.markScrollable(); });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.markScrollable()) : undefined;
    ro?.observe(this.host.nativeElement);
    this.destroyRef.onDestroy(() => ro?.disconnect());
  }

  markScrollable(): void {
    this.host.nativeElement.querySelectorAll<HTMLElement>('.code-block').forEach((block) => {
      const pre = block.querySelector('pre');
      const scrollable = !!pre && pre.scrollWidth > pre.clientWidth + 2;
      block.classList.toggle('is-scrollable', scrollable);
      if (pre && !pre.dataset['scrollBound']) {
        pre.dataset['scrollBound'] = '1';
        pre.addEventListener('scroll', () => block.classList.toggle('is-scrolled-end', pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2), { passive: true });
      }
    });
  }

  async onClick(ev: MouseEvent): Promise<void> {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const copy = target.closest<HTMLButtonElement>('.code-copy');
    if (copy) {
      const pre = copy.closest('.code-block')?.querySelector('pre');
      const text = pre?.textContent ?? '';
      try {
        await navigator.clipboard.writeText(text.replace(/\n$/, ''));
        copy.textContent = 'Copied';
        copy.classList.add('is-copied');
        setTimeout(() => { copy.textContent = 'Copy'; copy.classList.remove('is-copied'); }, 1600);
      } catch {
        this.toasts.error('Clipboard access was blocked by the browser.');
      }
      return;
    }
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor) {
      ev.preventDefault();
      const id = decodeURIComponent(anchor.getAttribute('href')!.slice(1));
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (el) history.replaceState(null, '', `#${id}`);
    }
  }
}
