import { Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { ApiService, type IdeStatus, errorMessage } from '../core/api.service';
import { CourseStore } from '../core/course.store';
import { ToastService } from '../core/toast.service';

/** The embedded code-server iframe, with preparing/starting/failed states and the desktop VS Code fallback. */
@Component({
  selector: 'app-ide-pane',
  template: `
    @let st = status();
    @if (st?.ready && src()) {
      <iframe class="ide" [src]="src()" title="Embedded VS Code (code-server) on your practice repository" allow="clipboard-read; clipboard-write; fullscreen" referrerpolicy="no-referrer"></iframe>
    } @else {
      <div class="placeholder">
        <div class="placeholder__card">
          @if (preparing()) {
            <span class="spinner spinner--lg"></span>
            <h3>Preparing your practice repository</h3>
            <p>Copying lesson 01 from the answer key and installing dependencies. The IDE opens here when it is ready.</p>
          } @else if (!st) {
            <span class="spinner spinner--lg"></span>
            <h3>Connecting to the IDE…</h3>
          } @else if (!st.enabled) {
            <h3>Embedded IDE disabled</h3>
            <p>The server was started with <code>LEDGER_NO_IDE=1</code>. Use your own editor on <code>practice/</code>.</p>
            <button class="btn btn--primary" type="button" (click)="openDesktop()">Open practice/ in VS Code</button>
          } @else if (!st.installed) {
            <h3>code-server is not installed</h3>
            <p>Expected it under <code>~/.local/share/ledger-course/ide/</code>. The build panel still works on its own — edit <code>practice/</code> with your editor.</p>
            <button class="btn btn--primary" type="button" (click)="openDesktop()">Open practice/ in VS Code</button>
          } @else if (st.running && !st.ready) {
            <span class="spinner spinner--lg"></span>
            <h3>Starting code-server…</h3>
            <p class="muted">{{ st.lastError || 'Waiting for the editor to answer on ' + st.url }}</p>
          } @else {
            <h3>The embedded IDE is not running</h3>
            <p class="muted">{{ st.lastError || 'It stopped unexpectedly.' }}</p>
            <div class="row">
              <button class="btn btn--primary" type="button" (click)="restart()" [disabled]="busy()">@if (busy()) { <span class="spinner"></span> } Restart IDE</button>
              <button class="btn" type="button" (click)="openDesktop()">Open practice/ in VS Code</button>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: block; height: 100%; min-height: 0; background: var(--bg); }
    .ide { display: block; width: 100%; height: 100%; border: 0; background: #1e1e1e; }
    .placeholder { height: 100%; display: grid; place-items: center; padding: 24px; background: repeating-linear-gradient(135deg, transparent 0 14px, color-mix(in srgb, var(--border) 40%, transparent) 14px 15px); }
    .placeholder__card { max-width: 380px; text-align: center; padding: 26px 24px; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow); display: grid; gap: 10px; justify-items: center; }
    h3 { margin: 0; font-size: 15px; font-weight: 600; }
    p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--text-2); }
    .muted { color: var(--muted); }
    .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .spinner--lg { width: 22px; height: 22px; border-width: 2.5px; }
    code { font-size: 12px; background: var(--surface-2); padding: 1px 5px; border-radius: 4px; }
  `,
})
export class IdePane {
  readonly status = input<IdeStatus | undefined>(undefined);
  /** Optional URL override (payload URL that opens a file); otherwise the folder URL from the status. */
  readonly url = input<string | undefined>(undefined);
  readonly preparing = input<boolean>(false);

  private readonly sanitizer = inject(DomSanitizer);
  private readonly api = inject(ApiService);
  private readonly store = inject(CourseStore);
  private readonly toasts = inject(ToastService);
  protected readonly busy = signal(false);

  protected readonly src = computed<SafeResourceUrl | undefined>(() => {
    const u = this.url() ?? this.status()?.embedUrl;
    return u ? this.sanitizer.bypassSecurityTrustResourceUrl(u) : undefined;
  });

  async restart(): Promise<void> {
    this.busy.set(true);
    try {
      const st = await this.api.ideStart();
      this.store.ide.set(st);
      this.store.watchIde();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async openDesktop(): Promise<void> {
    try {
      const r = await this.api.ideOpenDesktop();
      if (r.ok) this.toasts.success('Opening practice/ in Visual Studio Code');
      else this.toasts.error(r.message ?? 'Could not open Visual Studio Code');
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }
}
