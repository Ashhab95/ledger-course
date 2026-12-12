import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ApiService, type CheckEvent, type CheckResult, type DiffResponse, type Hint, type Lesson, errorMessage } from '../core/api.service';
import { ToastService } from '../core/toast.service';
import { MOD } from '../core/shortcuts.service';
import { ConfirmDialog } from '../shared/confirm-dialog';
import { DiffView } from './diff-view';

type Tab = 'task' | 'hints' | 'checks' | 'solution';
interface CheckRow { id: string; title: string; state: 'pending' | 'running' | 'pass' | 'fail' | 'timeout'; durationMs?: number; output?: string; open?: boolean }

/** The build drawer: task + files, hints 1–3, streamed checks, solution diff, reset / apply with confirmation. */
@Component({
  selector: 'app-build-drawer',
  imports: [ConfirmDialog, DiffView, DatePipe],
  template: `
    @let l = lesson();
    <div class="drawer">
      <div class="grab" role="separator" aria-orientation="horizontal" aria-label="Drag to resize the build drawer; double-click to expand or collapse" tabindex="0" (pointerdown)="grabDown.emit($event)" (dblclick)="expand.emit()" (keydown.enter)="expand.emit()"><span></span></div>
      <nav class="tabs" role="tablist" aria-label="Build drawer">
        <div class="segmented">
        @for (t of tabs; track t.id) {
          <button class="segmented__item" role="tab" type="button" [id]="'tab-' + t.id" [attr.aria-selected]="tab() === t.id" [class.segmented__item--active]="tab() === t.id" (click)="tab.set(t.id)">
            {{ t.label }}
            @if (t.id === 'checks' && summary(); as s) {
              <span class="tab__badge" [class.tab__badge--ok]="s.failed === 0" [class.tab__badge--bad]="s.failed > 0">{{ s.passed }}/{{ s.total }}</span>
            } @else if (t.id === 'hints' && revealed().length) {
              <span class="tab__badge">{{ revealed().length }}/{{ l.hintsCount }}</span>
            }
          </button>
        }
        </div>
        <span class="grow"></span>
        <button class="btn btn--sm btn--gradient run" type="button" (click)="runChecks()" [disabled]="running() || !l.checks.length || !practiceReady()" [title]="'Check my work (' + mod + '+Enter)'" aria-label="Check my work">
          @if (running()) { <span class="spinner spinner--dark"></span> } @else {
            <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.4 2.7a.6.6 0 0 0-.9.5Z"/></svg>
          }
          <span class="run__label">Check my work</span><span class="run__short">Check</span>
        </button>
        <button class="btn btn--ghost btn--sm btn--icon" type="button" (click)="expand.emit()" [attr.aria-label]="expanded() ? 'Collapse the drawer to half height' : 'Expand the drawer to full height'" [title]="expanded() ? 'Collapse' : 'Expand'">
          @if (expanded()) {
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>
          } @else {
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 4-4 4 4"/></svg>
          }
        </button>
        <button class="btn btn--ghost btn--sm btn--icon close" type="button" (click)="close.emit()" aria-label="Close the build drawer" title="Close (⌘⇧B)">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
        </button>
      </nav>

      <div class="panel scroll" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()">
        @switch (tab()) {
          @case ('task') {
            @if (!practiceReady()) {
              <div class="note note--warn">Your practice repository is not ready yet, so starting, checking and resetting are disabled for now.</div>
            } @else if (l.status === 'not-started' && l.id !== 'sample') {
              <div class="start">
                <div>
                  <strong>Start this lesson</strong>
                  <p>Copies this lesson's check files (tests) into <code>practice/</code> and tags <code>lesson-{{ l.id }}-start</code>. Your own work is kept.</p>
                </div>
                <button class="btn btn--primary" type="button" (click)="start()" [disabled]="busy()">@if (busy()) { <span class="spinner"></span> } Start lesson {{ l.id }}</button>
              </div>
            }
            @if (taskHtml(); as task) {
              <h3 class="h">Your task</h3>
              <div class="task lesson-body" [innerHTML]="task"></div>
            }
            <h3 class="h">Files to touch</h3>
            @if (l.files.length) {
              <ul class="files">
                @for (f of l.files; track f) {
                  <li><button class="file" type="button" (click)="openFile.emit(f)" [title]="'Open ' + f + ' in the IDE'"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 1.5h5l3 3v10H4z"/><path d="M9 1.5v3h3"/></svg><code>{{ f }}</code></button></li>
                }
              </ul>
              <p class="hint-text">Click a file to open it in the IDE. Files that do not exist yet are created by you.</p>
            } @else {
              <p class="muted">This lesson lists no files (see the task in the lesson text).</p>
            }
            <h3 class="h">Checks for this lesson</h3>
            @if (l.checks.length) {
              <ol class="checklist">
                @for (c of l.checks; track c.id) { <li>{{ c.title }}</li> }
              </ol>
            } @else { <p class="muted">No checks defined yet.</p> }
            @if (l.lastCheck; as lc) {
              <p class="muted small">Last run {{ lc.passed }}/{{ lc.total }} passed · {{ lc.at | date:'medium' }}</p>
            }
          }
          @case ('hints') {
            @if (!l.hintsCount) {
              <p class="muted">No hints for this lesson.</p>
            } @else {
              <p class="hint-text">Hints get more specific. Reveal them one at a time ({{ mod }}+Shift+H).</p>
              <ol class="hints">
                @for (h of revealed(); track h.level) {
                  <li class="hint"><span class="hint__lvl">Hint {{ h.level }}</span><div class="hint__text" [innerHTML]="inline(h.text)"></div></li>
                }
              </ol>
              @if (revealed().length < l.hintsCount) {
                <button class="btn" type="button" (click)="nextHint()" [disabled]="busy()">Reveal hint {{ revealed().length + 1 }} of {{ l.hintsCount }}</button>
              } @else {
                <p class="muted small">All hints revealed.</p>
              }
            }
          }
          @case ('checks') {
            @if (!rows().length) {
              <div class="empty">
                <p>Run the checks to see each one pass or fail here, live.</p>
                <button class="btn btn--primary" type="button" (click)="runChecks()" [disabled]="running() || !l.checks.length || !practiceReady()">Check my work</button>
              </div>
            } @else {
              <ul class="results">
                @for (r of rows(); track r.id; let i = $index) {
                  <li class="result result--{{ r.state }}" [style.--i]="i">
                    <button class="result__head" type="button" (click)="toggleRow(r.id)" [attr.aria-expanded]="!!r.open" [disabled]="!r.output">
                      <span class="result__icon" aria-hidden="true">
                        @switch (r.state) {
                          @case ('running') { <span class="spinner"></span> }
                          @case ('pass') { <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg> }
                          @case ('fail') { <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg> }
                          @case ('timeout') { <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg> }
                          @default { <span class="dot"></span> }
                        }
                      </span>
                      <span class="result__title">{{ r.title }}</span>
                      <span class="result__state">{{ stateLabel(r.state) }}</span>
                      @if (r.durationMs !== undefined) { <span class="result__dur">{{ fmtMs(r.durationMs) }}</span> }
                    </button>
                    @if (r.open && r.output) {
                      <pre class="result__out">{{ r.output }}</pre>
                    }
                  </li>
                }
              </ul>
              @if (summary(); as s) {
                <div class="summary" [class.summary--ok]="s.failed === 0" [class.summary--bad]="s.failed > 0">
                  @if (s.failed === 0) {
                    <strong>All {{ s.total }} checks passed.</strong>
                    @if (l.next) { <button class="btn btn--sm btn--primary" type="button" (click)="next.emit()">Next lesson →</button> }
                  } @else {
                    <strong>{{ s.failed }} of {{ s.total }} failed.</strong>
                    <span class="muted">Open a failed check to read its output, or reveal a hint.</span>
                    <button class="btn btn--sm" type="button" (click)="tab.set('hints')">Hints</button>
                  }
                </div>
              } @else if (streamError(); as err) {
                <div class="note note--warn">{{ err }}</div>
              }
            }
          }
          @case ('solution') {
            <div class="sol-actions">
              <button class="btn" type="button" (click)="loadDiff()" [disabled]="diffLoading()">@if (diffLoading()) { <span class="spinner"></span> } {{ diff() ? 'Refresh diff' : 'Show solution diff' }}</button>
              @if (!expanded()) { <button class="btn btn--ghost" type="button" (click)="expand.emit()" title="Give the diff the whole pane">Expand</button> }
              <span class="grow"></span>
              <button class="btn btn--danger btn--sm" type="button" (click)="confirm.set('reset')" [disabled]="!canMutate()" [title]="mutateReason() ?? ('git reset --hard lesson-' + l.id + '-start && git clean -fd')">Reset</button>
              <button class="btn btn--sm" type="button" (click)="confirm.set('apply')" [disabled]="!canMutate()" [title]="mutateReason() ?? 'Copy the files the answer key changes in this lesson into practice/'">Apply solution</button>
            </div>
            @if (mutateReason(); as why) { <p class="muted small reason">{{ why }}</p> }
            @if (diffError(); as err) { <div class="note note--warn">{{ err }}</div> }
            @if (diff(); as d) {
              <app-diff-view [diff]="d" />
            } @else if (!diffLoading() && !diffError()) {
              <p class="muted">The diff shows exactly what changes between <code>lesson-{{ l.id }}-start</code> and <code>lesson-{{ l.id }}-solution</code> in the answer key. Try the task first.</p>
            }
          }
        }
      </div>
    </div>

    @if (confirm() === 'reset') {
      <app-confirm-dialog title="Reset to the lesson start?" body="This discards every change you made since starting this lesson and deletes untracked files in practice/. Your commits before the lesson start are untouched." [detail]="'git reset --hard lesson-' + l.id + '-start && git clean -fd'" confirmLabel="Reset my repo" (confirm)="doReset()" (cancel)="confirm.set(undefined)" />
    } @else if (confirm() === 'apply') {
      <app-confirm-dialog title="Apply the solution?" body="Copies every file the answer key changes in this lesson into practice/ (overwriting yours) and commits. Use it when you are stuck and have read the diff." confirmLabel="Apply solution" [danger]="false" (confirm)="doApply()" (cancel)="confirm.set(undefined)" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; height: 100%; position: relative; overflow: hidden; container-type: inline-size; background: rgba(10, 10, 10, 0.78); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); border: 1px solid var(--glass-border); border-bottom: 0; border-radius: inherit; box-shadow: 0 -18px 60px rgba(0, 0, 0, 0.6), 0 1px 0 rgba(255, 255, 255, 0.08) inset; }
    :host::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 120px; background: var(--glass-highlight); pointer-events: none; }
    .grab { position: relative; display: flex; justify-content: center; width: 100%; padding: 8px 0 2px; cursor: ns-resize; touch-action: none; }
    .grab span { width: 40px; height: 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.22); transition: transform var(--t-fast) var(--ease-hover), opacity var(--t-fast); }
    .grab:hover span, .grab:focus-visible span { transform: scaleX(1.15); opacity: 0.9; }
    .grab:focus-visible { outline: none; }
    .grab:focus-visible span { background: var(--accent); }
    .run__short { display: none; }
    @container (max-width: 620px) { .run .run__label { display: none; } .run .run__short { display: inline; } .segmented__item { padding: 0 10px; } }
    @container (max-width: 520px) { .tabs .close { display: none; } .segmented__item { padding: 0 8px; font-size: 12.5px; } .tab__badge { padding: 0 4px; } }
    @container (max-width: 470px) { .run .run__short { display: none; } .run { padding: 0 10px; } }
    .drawer { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .tabs { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 2px 10px 8px; border-bottom: 1px solid var(--glass-border-soft); flex: none; }
    .tabs .run { margin-left: auto; }
    .tab__badge { font-family: var(--mono); font-size: 10.5px; padding: 0 6px; border-radius: 6px; background: var(--glass-bg-strong); color: var(--text-2); }
    .tab__badge--ok { background: var(--success-soft); color: var(--success); }
    .tab__badge--bad { background: var(--danger-soft); color: var(--danger); }
    .grow { flex: 1; }
    .run { height: 30px; border-radius: 999px; padding: 0 14px; }
    .spinner--dark { border-color: rgba(11, 13, 18, 0.25); border-top-color: #0b0d12; }
    .panel { position: relative; flex: 1; min-height: 0; padding: 14px 16px 20px; font-size: 13.5px; overflow-x: hidden; }
    .h { margin: 14px 0 8px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
    .h:first-child { margin-top: 0; }
    .muted { color: var(--muted); }
    .small { font-size: 12px; }
    .hint-text { margin: 6px 0 10px; font-size: 12.5px; color: var(--muted); }
    .note { padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--glass-border); background: var(--surface); font-size: 13px; }
    .note--warn { border-color: color-mix(in srgb, var(--warning) 45%, transparent); background: var(--warning-soft); }
    .start { display: flex; align-items: center; gap: 14px; padding: 12px 14px; margin-bottom: 14px; border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--glass-border)); border-radius: var(--radius); background: var(--accent-soft); }
    .start p { margin: 4px 0 0; font-size: 12.5px; color: var(--text-2); }
    .start .btn { margin-left: auto; flex: none; }
    .files { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .file { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 6px 10px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--text); text-align: left; transition: background var(--t-fast) var(--ease-hover), border-color var(--t-fast), transform var(--t-fast) var(--ease-hover); }
    .file:hover { background: var(--glass-bg-strong); border-color: var(--glass-border-soft); }
    .file:active { transform: scale(0.98); }
    .file svg { width: 14px; height: 14px; color: var(--muted); flex: none; }
    .file code { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .checklist { margin: 0; padding-left: 20px; color: var(--text-2); font-size: 13px; }
    .checklist li { margin: 3px 0; }
    .hints { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 8px; }
    .hint { padding: 10px 12px; border: 1px solid var(--glass-border); border-left: 3px solid var(--accent-2); border-radius: var(--radius-sm); background: var(--surface); animation: reveal var(--t-slow) var(--ease-sheet) both; }
    .hint__lvl { display: block; font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-2); margin-bottom: 4px; }
    .hint__text { line-height: 1.55; }
    .hint__text code { font-size: 12px; background: var(--surface-2); padding: 1px 5px; border-radius: 4px; }
    .empty { display: grid; gap: 10px; justify-items: start; color: var(--text-2); }
    .empty p { margin: 0; }
    .results { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
    .result { border: 1px solid var(--glass-border); border-radius: var(--radius-sm); background: var(--surface); overflow: hidden; transition: border-color var(--t); animation: reveal 260ms var(--ease-hover) both; animation-delay: calc(var(--i, 0) * 40ms); }
    @keyframes reveal { from { opacity: 0; transform: translateY(6px); } }
    .result--pass { border-color: color-mix(in srgb, var(--success) 40%, var(--border)); }
    .result--fail, .result--timeout { border-color: color-mix(in srgb, var(--danger) 45%, var(--border)); }
    .result--running { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
    .result__head { width: 100%; display: grid; grid-template-columns: 20px 1fr auto auto; align-items: center; gap: 10px; padding: 8px 10px; border: 0; background: transparent; color: var(--text); text-align: left; font-size: 13px; }
    .result__head:disabled { cursor: default; }
    .result__head:not(:disabled):hover { background: var(--surface-2); }
    .result__icon { display: inline-grid; place-items: center; width: 20px; height: 20px; }
    .result__icon svg { width: 15px; height: 15px; }
    .result--pass .result__icon { color: var(--success); }
    .result--fail .result__icon, .result--timeout .result__icon { color: var(--danger); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--border-strong); }
    .result__state { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
    .result--pass .result__state { color: var(--success); }
    .result--fail .result__state, .result--timeout .result__state { color: var(--danger); }
    .result--running .result__state { color: var(--accent); }
    .result__dur { font-family: var(--mono); font-size: 11px; color: var(--muted); min-width: 44px; text-align: right; }
    .result__out { margin: 0; padding: 10px 12px; border-top: 1px solid var(--border); background: var(--code-bg); font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; max-height: 260px; overflow: auto; color: var(--text-2); }
    .summary { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--glass-border); background: var(--surface); animation: reveal 260ms var(--ease-hover) both; }
    .summary--ok { border-color: color-mix(in srgb, var(--success) 45%, transparent); background: var(--success-soft); }
    .summary--bad { border-color: color-mix(in srgb, var(--danger) 40%, transparent); background: var(--danger-soft); }
    .summary .btn { margin-left: auto; }
    .sol-actions { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
    .reason { margin: 0 0 12px; }
    .task { font-size: 13.5px; line-height: 1.55; margin-bottom: 6px; }
    .task :is(ol, ul) { padding-left: 20px; margin: 0 0 8px; }
    .task p { margin: 0 0 8px; }
    .task .callout { margin: 4px 0 10px; padding: 14px 14px 2px; }
    .task .callout__tab { font-size: 10px; }
    .task code { font-size: 12px; }
  `,
})
export class BuildDrawer {
  readonly lesson = input.required<Lesson>();
  readonly practiceReady = input<boolean>(false);
  readonly openFile = output<string>();
  readonly changed = output<void>();
  readonly next = output<void>();
  readonly close = output<void>();
  readonly expand = output<void>();
  readonly grabDown = output<PointerEvent>();
  readonly expanded = input<boolean>(false);

  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly mod = MOD;
  protected readonly tabs: Array<{ id: Tab; label: string }> = [
    { id: 'task', label: 'Task' },
    { id: 'hints', label: 'Hints' },
    { id: 'checks', label: 'Checks' },
    { id: 'solution', label: 'Solution' },
  ];
  protected readonly tab = signal<Tab>('task');
  protected readonly busy = signal(false);
  protected readonly running = signal(false);
  protected readonly rows = signal<CheckRow[]>([]);
  protected readonly summary = signal<{ passed: number; failed: number; total: number } | undefined>(undefined);
  protected readonly streamError = signal<string | undefined>(undefined);
  protected readonly revealed = signal<Hint[]>([]);
  protected readonly diff = signal<DiffResponse | undefined>(undefined);
  protected readonly diffLoading = signal(false);
  protected readonly diffError = signal<string | undefined>(undefined);
  protected readonly confirm = signal<'reset' | 'apply' | undefined>(undefined);
  protected readonly lessonId = computed(() => this.lesson().id);
  protected readonly canMutate = computed(() => this.practiceReady() && this.lesson().id !== 'sample');
  protected readonly mutateReason = computed(() => !this.practiceReady() ? 'Reset and Apply solution become available once your practice repo is ready.' : this.lesson().id === 'sample' ? 'Reset and Apply solution are disabled for the development sample (it has no tags in the answer key).' : undefined);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly taskHtml = computed<SafeHtml | undefined>(() => { const t = this.lesson().taskHtml; return t ? this.sanitizer.bypassSecurityTrustHtml(t) : undefined; });
  private stop: (() => void) | undefined;

  constructor() {
    // reset per-lesson state when the lesson changes
    effect(() => {
      const id = this.lessonId();
      untracked(() => {
        this.stop?.();
        this.stop = undefined;
        this.running.set(false);
        this.rows.set([]);
        this.summary.set(undefined);
        this.streamError.set(undefined);
        this.revealed.set([]);
        this.diff.set(undefined);
        this.diffError.set(undefined);
        this.tab.set('task');
        void id;
      });
    });
  }

  async start(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await this.api.startLesson(this.lessonId());
      const n = r.added.length + r.patched.length + r.overwritten.length + (r.checkFiles?.length ?? 0);
      this.toasts.success(r.alreadyStarted ? `Lesson ${r.lesson} was already started.` : `Lesson ${r.lesson} started — ${n} file${n === 1 ? '' : 's'} brought in${r.overwritten.length ? `, ${r.overwritten.length} kept as .orig` : ''}.`);
      this.changed.emit();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async runChecks(): Promise<void> {
    const l = this.lesson();
    if (this.running() || !l.checks.length || !this.practiceReady()) return;
    if (l.status === 'not-started' && l.id !== 'sample') {
      // make sure the lesson's check files are in the repo first
      try { await this.api.startLesson(l.id); this.changed.emit(); } catch (e) { this.toasts.error(errorMessage(e)); return; }
    }
    this.tab.set('checks');
    this.running.set(true);
    this.summary.set(undefined);
    this.streamError.set(undefined);
    this.rows.set(l.checks.map((c) => ({ id: c.id, title: c.title, state: 'pending' })));
    this.stop = this.api.streamChecks(l.id, (ev: CheckEvent) => this.onEvent(ev), () => {
      this.running.set(false);
      this.stop = undefined;
      // mark anything still pending/running as not run
      this.rows.update((rows) => rows.map((r) => (r.state === 'running' || r.state === 'pending' ? (this.summary() ? r : { ...r, state: r.state === 'running' ? 'fail' : r.state, output: r.output ?? 'The connection closed before this check finished.' }) : r)));
      this.changed.emit();
    });
  }

  private onEvent(ev: CheckEvent): void {
    switch (ev.type) {
      case 'note':
        this.rows.set(ev.checks.map((c) => ({ id: c.id, title: c.title, state: 'pending' })));
        break;
      case 'start':
        this.rows.update((rows) => rows.map((r) => (r.id === ev.id ? { ...r, state: 'running' } : r)));
        break;
      case 'result': {
        const res = ev as CheckResult & { type: 'result' };
        this.rows.update((rows) => rows.map((r) => (r.id === res.id ? { ...r, state: res.status, durationMs: res.durationMs, output: res.output, open: res.status !== 'pass' } : r)));
        break;
      }
      case 'done':
        this.summary.set({ passed: ev.passed, failed: ev.failed, total: ev.total });
        if (ev.total > 0 && ev.failed === 0) this.toasts.success(`Lesson ${ev.lesson}: all ${ev.total} checks passed.`);
        break;
      case 'error':
        this.streamError.set(ev.message);
        break;
    }
  }

  toggleRow(id: string): void {
    this.rows.update((rows) => rows.map((r) => (r.id === id ? { ...r, open: !r.open } : r)));
  }

  async nextHint(): Promise<void> {
    const l = this.lesson();
    const level = this.revealed().length + 1;
    if (level > l.hintsCount || this.busy()) { if (l.hintsCount) this.tab.set('hints'); return; }
    this.busy.set(true);
    try {
      const h = await this.api.hint(l.id, level);
      this.revealed.update((hs) => [...hs, h]);
      this.tab.set('hints');
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async loadDiff(): Promise<void> {
    this.diffLoading.set(true);
    this.diffError.set(undefined);
    try {
      this.diff.set(await this.api.diff(this.lessonId()));
      if (!this.expanded()) this.expand.emit(); // a diff needs the whole pane
    } catch (e) {
      this.diffError.set(errorMessage(e));
    } finally {
      this.diffLoading.set(false);
    }
  }

  async doReset(): Promise<void> {
    this.confirm.set(undefined);
    try {
      const r = await this.api.reset(this.lessonId());
      this.toasts.success(`Reset to lesson-${r.lesson}-start (${r.head}).`);
      this.rows.set([]);
      this.summary.set(undefined);
      this.changed.emit();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  async doApply(): Promise<void> {
    this.confirm.set(undefined);
    try {
      const r = await this.api.applySolution(this.lessonId());
      this.toasts.success(`Solution applied: ${r.files.length} file${r.files.length === 1 ? '' : 's'} written${r.deleted.length ? `, ${r.deleted.length} removed` : ''}.`);
      this.changed.emit();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  stateLabel(s: CheckRow['state']): string {
    return s === 'pass' ? 'passed' : s === 'fail' ? 'failed' : s === 'timeout' ? 'timed out' : s === 'running' ? 'running' : 'queued';
  }

  fmtMs(ms: number): string {
    return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
  }

  /** Minimal inline markdown for hints: `code` and **bold**. */
  inline(text: string): string {
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }
}
