import { Component, inject, input, signal } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import type { DiffFile, DiffResponse } from '../core/api.service';

/** Solution diff: file headers with +/- stats, hunks, per-line syntax colours (highlighted on the server). */
@Component({
  selector: 'app-diff-view',
  template: `
    @let d = diff();
    @if (summaryBar()) {
    <div class="summary">
      <span>{{ d.files.length }} file{{ d.files.length === 1 ? '' : 's' }} changed</span>
      <span class="add">+{{ totalAdd(d) }}</span>
      <span class="del">−{{ totalDel(d) }}</span>
      @if (d.from) { <span class="range"><code>{{ d.from }}</code> → <code>{{ d.to }}</code></span> }
      <span class="grow"></span>
      <button class="btn btn--ghost btn--sm" type="button" (click)="toggleAll()">{{ collapsed().size ? 'Expand all' : 'Collapse all' }}</button>
    </div>
    }
    @for (f of d.files; track f.newPath + f.oldPath) {
      <section class="diff-file">
        <button class="diff-file__head" type="button" (click)="toggle(f)" [attr.aria-expanded]="!collapsed().has(key(f))">
          <svg class="chev" [class.chev--open]="!collapsed().has(key(f))" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3 5 5-5 5"/></svg>
          <span class="status status--{{ f.status }}">{{ statusLabel(f.status) }}</span>
          <span class="diff-file__path" [title]="f.newPath || f.oldPath"><span>{{ f.status === 'renamed' ? f.oldPath + ' → ' + f.newPath : f.newPath || f.oldPath }}</span></span>
          <span class="diff-file__stat"><span class="add">+{{ f.additions }}</span><span class="del">−{{ f.deletions }}</span></span>
        </button>
        @if (!collapsed().has(key(f))) {
          <div class="diff-file__body">
          @if (f.binary) {
            <p class="binary">Binary file</p>
          } @else if (!f.hunks.length) {
            <p class="binary">{{ f.status === 'added' ? 'Empty file added' : 'No textual changes' }}</p>
          }
          @for (h of f.hunks; track $index) {
            <div class="diff-hunk__header">{{ h.header }}</div>
            <table class="diff-table">
              <tbody>
                @for (l of h.lines; track $index) {
                  <tr class="diff-line diff-line--{{ l.kind }}">
                    <td class="no">{{ l.oldNo ?? '' }}</td>
                    <td class="no">{{ l.newNo ?? '' }}</td>
                    <td class="sign">{{ l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ' ' }}</td>
                    <td class="code" [style.--ind]="l.ind ?? 0" [innerHTML]="safe(l.html)"></td>
                  </tr>
                }
              </tbody>
            </table>
          }
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    .summary { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; font-size: 12.5px; color: var(--text-2); }
    .summary .range { color: var(--muted); }
    .summary code { font-size: 11.5px; }
    .add { color: var(--success); font-family: var(--mono); }
    .del { color: var(--danger); font-family: var(--mono); }
    .grow { flex: 1; }
    .diff-file__head { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: var(--code-bg); border: 0; border-bottom: 1px solid var(--code-border); font-family: var(--mono); font-size: 12px; text-align: left; color: var(--text); cursor: pointer; }
    .diff-file__head:hover { background: var(--fill); }
    .chev { width: 12px; height: 12px; color: var(--muted); transition: transform var(--t); flex: none; }
    .chev--open { transform: rotate(90deg); }
    .status { font-family: var(--sans); font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; padding: 1px 6px; border-radius: 4px; background: var(--fill-2); color: var(--muted); flex: none; }
    .status--added { color: var(--success); background: var(--success-soft); }
    .status--deleted { color: var(--danger); background: var(--danger-soft); }
    .status--modified { color: var(--warning); background: var(--warning-soft); }
    .binary { margin: 0; padding: 10px 12px; font-size: 12.5px; color: var(--muted); font-style: italic; }
  `,
})
export class DiffView {
  readonly diff = input.required<DiffResponse>();
  /** Hide the "n files changed" bar (used when one file is shown under its own heading). */
  readonly summaryBar = input<boolean>(true);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly collapsed = signal(new Set<string>());

  key(f: DiffFile): string { return f.newPath || f.oldPath; }
  safe(html: string): SafeHtml { return this.sanitizer.bypassSecurityTrustHtml(html); }
  totalAdd(d: DiffResponse): number { return d.files.reduce((s, f) => s + f.additions, 0); }
  totalDel(d: DiffResponse): number { return d.files.reduce((s, f) => s + f.deletions, 0); }
  statusLabel(s: DiffFile['status']): string { return s === 'added' ? 'new' : s === 'deleted' ? 'deleted' : s === 'renamed' ? 'renamed' : 'modified'; }

  toggle(f: DiffFile): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      const k = this.key(f);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  toggleAll(): void {
    this.collapsed.update((set) => (set.size ? new Set() : new Set(this.diff().files.map((f) => this.key(f)))));
  }
}
