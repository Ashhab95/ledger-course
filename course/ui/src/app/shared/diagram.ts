import { Component, computed, inject, input, output } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { type DiagramSpec, renderDiagramSafe } from '../../../../diagrams/src/index';

/** Renders a diagram-kit spec inline (same module the server uses for lesson figures). */
@Component({
  selector: 'app-diagram',
  template: `<div class="diagram" [innerHTML]="html()" (click)="onClick($event)"></div>`,
  styles: `
    :host { display: block; }
    :host ::ng-deep .dk-figure { margin: 0; }
    :host ::ng-deep .dk-node[data-node] { cursor: pointer; }
    :host ::ng-deep .dk-node[data-node]:hover rect { filter: brightness(1.15); }
    :host ::ng-deep .dk-figure .dk-svg { background: var(--surface-figure); border-radius: 8px; }
  `,
})
export class Diagram {
  readonly spec = input.required<DiagramSpec | undefined>();
  readonly caption = input<boolean>(true);
  readonly idPrefix = input<string>('dg');
  readonly nodeClick = output<string>();
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly html = computed<SafeHtml>(() => {
    const spec = this.spec();
    if (!spec) return '';
    const { html } = renderDiagramSafe(spec, { idPrefix: this.idPrefix(), caption: this.caption() });
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });

  onClick(ev: MouseEvent): void {
    const el = (ev.target as Element | null)?.closest<HTMLElement>('[data-node]');
    if (el?.dataset['node']) this.nodeClick.emit(el.dataset['node']);
  }
}
