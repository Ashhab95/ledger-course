import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import type { Lesson } from '../core/api.service';
import { ToastService } from '../core/toast.service';

/** Server-rendered lesson HTML (marked + shiki + diagram kit) with copy buttons and in-page anchors wired up. */
@Component({
  selector: 'app-lesson-article',
  template: `<div class="lesson-body" [innerHTML]="html()" (click)="onClick($event)"></div>`,
  styles: `:host { display: block; }`,
})
export class LessonArticle {
  readonly lesson = input.required<Lesson>();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toasts = inject(ToastService);

  protected readonly html = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(this.lesson().html));

  async onClick(ev: MouseEvent): Promise<void> {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const copy = target.closest<HTMLButtonElement>('.code-copy');
    if (copy) {
      // every line is its own block element (soft wrap), so rebuild the text line by line
      const lines = [...(copy.closest('.code-block')?.querySelectorAll('pre .line') ?? [])].map((l) => (l.textContent ?? '').replace(/^\s*[$#>] /, (m) => (l.classList.contains('term-cmd') ? '' : m)));
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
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
      el?.scrollIntoView({ block: 'start' });
      if (el) history.replaceState(null, '', `#${id}`);
    }
  }
}
