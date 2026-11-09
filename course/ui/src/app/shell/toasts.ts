import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toasts',
  template: `
    <div class="stack" aria-live="polite" aria-atomic="false">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast" [class.toast--success]="t.kind === 'success'" [class.toast--danger]="t.kind === 'danger'" role="status">
          <span class="toast__text">{{ t.text }}</span>
          <button class="btn btn--ghost btn--icon btn--sm" type="button" (click)="toasts.dismiss(t.id)" aria-label="Dismiss">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .stack { position: fixed; right: 16px; bottom: 16px; z-index: 70; display: flex; flex-direction: column; gap: 8px; max-width: min(420px, calc(100vw - 32px)); }
    .toast { display: flex; align-items: flex-start; gap: 8px; padding: 10px 10px 10px 14px; border-radius: var(--radius); border: 1px solid var(--border-strong); border-left: 3px solid var(--accent); background: var(--surface); box-shadow: var(--shadow); font-size: 13px; line-height: 1.5; animation: in 150ms cubic-bezier(0.2, 0, 0, 1); }
    @keyframes in { from { transform: translateY(8px); opacity: 0; } }
    .toast--success { border-left-color: var(--success); }
    .toast--danger { border-left-color: var(--danger); }
    .toast__text { white-space: pre-wrap; word-break: break-word; }
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}
