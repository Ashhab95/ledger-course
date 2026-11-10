import { Component, input, output } from '@angular/core';

/** A small modal confirmation used for destructive repo operations (reset, apply solution). */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <div class="backdrop" (click)="cancel.emit()">
      <div class="dialog glass-strong" role="alertdialog" aria-modal="true" [attr.aria-labelledby]="'cd-title'" (click)="$event.stopPropagation()" (keydown.escape)="cancel.emit()">
        <h2 id="cd-title">{{ title() }}</h2>
        <p class="body">{{ body() }}</p>
        @if (detail(); as d) {
          <pre class="detail">{{ d }}</pre>
        }
        <div class="actions">
          <button class="btn" type="button" (click)="cancel.emit()" autofocus>Cancel</button>
          <button class="btn" [class.btn--danger]="danger()" [class.btn--primary]="!danger()" type="button" (click)="confirm.emit()">{{ confirmLabel() }}</button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(5, 7, 12, 0.45); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); animation: fade var(--t) ease-out; }
    @keyframes fade { from { opacity: 0; } }
    .dialog { width: min(460px, calc(100vw - 32px)); border-radius: var(--radius-xl); box-shadow: var(--shadow-pop); padding: 20px 22px; animation: pop var(--t-slow) var(--ease-sheet); }
    @keyframes pop { from { transform: translateY(14px) scale(0.97); opacity: 0; } }
    h2 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
    .body { margin: 0 0 14px; color: var(--text-2); font-size: 14px; line-height: 1.6; }
    .detail { margin: 0 0 14px; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--code-bg); border: 1px solid var(--border); font-size: 12px; max-height: 160px; overflow: auto; white-space: pre-wrap; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; }
  `,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly body = input.required<string>();
  readonly detail = input<string | undefined>(undefined);
  readonly confirmLabel = input<string>('Confirm');
  readonly danger = input<boolean>(true);
  readonly confirm = output<void>();
  readonly cancel = output<void>();
}
