import { Component, inject } from '@angular/core';
import { SHORTCUTS, ShortcutsService } from '../core/shortcuts.service';

@Component({
  selector: 'app-shortcuts-overlay',
  template: `
    @if (shortcuts.helpOpen()) {
      <div class="backdrop" animate.leave="overlay-out" (click)="shortcuts.helpOpen.set(false)">
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="sc-title" (click)="$event.stopPropagation()">
          <header class="dialog__head">
            <h2 id="sc-title">Keyboard shortcuts</h2>
            <button class="btn btn--ghost btn--icon" type="button" (click)="shortcuts.helpOpen.set(false)" aria-label="Close" autofocus>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          </header>
          <ul class="list">
            @for (s of list; track s.action) {
              <li>
                <span class="label">{{ s.label }}</span>
                <span class="keys">
                  @for (k of s.keys; track $index) {
                    <kbd class="key">{{ k }}</kbd>
                  }
                </span>
              </li>
            }
            <li><span class="label">Close dialogs</span><span class="keys"><kbd class="key">Esc</kbd></span></li>
          </ul>
        </div>
      </div>
    }
  `,
  styles: `
    .backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: var(--scrim); animation: fade var(--t) ease-out; }
    @keyframes fade { from { opacity: 0; } }
    .dialog { width: min(440px, calc(100vw - 32px)); border-radius: var(--radius); border: 1px solid var(--border-strong); background: var(--bg); box-shadow: var(--shadow-pop); padding: 16px 20px 20px; animation: pop var(--t) var(--ease-sheet); }
    @keyframes pop { from { transform: translateY(14px) scale(0.97); opacity: 0; } }
    .dialog__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    h2 { margin: 0; font-size: 15px; font-weight: 600; }
    .list { list-style: none; margin: 0; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--border); font-size: 13.5px; }
    li:first-child { border-top: 0; }
    .keys { display: flex; gap: 4px; }
  `,
})
export class ShortcutsOverlay {
  protected readonly shortcuts = inject(ShortcutsService);
  protected readonly list = SHORTCUTS;
}
