import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ApiService, type CheckEvent, type CheckResult, type CompareResult, type DiffResponse, type Hint, type Lesson, type RevealFile, type RevealResult, type Verdict, errorMessage } from '../core/api.service';
import { ToastService } from '../core/toast.service';
import { MOD } from '../core/shortcuts.service';
import { ConfirmDialog } from '../shared/confirm-dialog';
import { DiffView } from './diff-view';
import { SegmentedThumb } from '../shared/segmented-thumb';

type Tab = 'task' | 'hints' | 'checks' | 'solution';
interface CheckRow { id: string; title: string; state: 'pending' | 'running' | 'pass' | 'fail' | 'timeout'; durationMs?: number; output?: string; open?: boolean }

/** The build drawer: task + files, hints 1–3, "Check my work" (streamed checks + a file-by-file comparison with the answer key), and the deliberate "Reveal solution" step with per-file diffs, apply and reset. */
@Component({
  selector: 'app-build-drawer',
  imports: [ConfirmDialog, DiffView, DatePipe, SegmentedThumb],
  template: `
    @let l = lesson();
    <div class="drawer">
      <div class="grab" role="separator" aria-orientation="horizontal" aria-label="Resize the build sheet" [attr.aria-valuenow]="sheetNow()" [attr.aria-valuemin]="sheetMin()" [attr.aria-valuemax]="sheetMax()" [attr.aria-valuetext]="sheetNow() ? sheetNow() + ' pixels high' : null" title="Drag to resize · arrow keys · double-click or Enter for full height" tabindex="0" (pointerdown)="grabDown.emit($event)" (dblclick)="expand.emit()" (keydown.enter)="expand.emit()" (keydown)="grabKey.emit($event)"><span></span></div>
      <nav class="tabs" role="tablist" aria-label="Build drawer">
        <div class="segmented" appSegmentedThumb>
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
        <button class="btn btn--sm run" type="button" (click)="runChecks()" [disabled]="running() || !l.checks.length || !practiceReady()" [title]="'Check my work (' + mod + '+Enter)'" aria-label="Check my work">
          @if (running()) { <span class="spinner"></span> } @else {
            <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.4 2.7a.6.6 0 0 0-.9.5Z"/></svg>
          }
          <span class="run__label">Check my work</span><span class="run__short">Check</span>
        </button>
        <button class="btn btn--ghost btn--sm btn--icon expand" type="button" (click)="expand.emit()" [attr.aria-label]="expanded() ? 'Collapse the sheet to its remembered height' : 'Expand the drawer to full height'" [title]="expanded() ? 'Collapse' : 'Expand'">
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
                  <li class="hint"><span class="hint__lvl">Hint {{ h.level }}</span><div class="hint__text" [innerHTML]="h.html ?? inline(h.text)"></div></li>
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
                <p>Press <strong>Check my work</strong> to run the checks: each one passes or fails here, live, and then your files are compared with the solution.</p>
                <div class="sol-actions">
                  @if (l.id !== 'sample') { <button class="btn" type="button" (click)="compare()" [disabled]="comparing() || !practiceReady()" title="Skip the checks and only compare your files with the answer key (uses the last check result)">Compare files only</button> }
                </div>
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
            @if (l.id !== 'sample' && (comparing() || comparison() || compareError())) {
              <section class="cmp" aria-label="Your files compared with the solution">
                <h3 class="h">Compared with the solution</h3>
                @if (comparing()) {
                  <p class="muted"><span class="spinner"></span> Comparing your files with the answer key…</p>
                } @else if (compareError(); as err) {
                  <div class="note note--warn">{{ err }}</div>
                } @else if (comparison(); as c) {
                  <p class="cmp__summary cmp__summary--{{ c.outcome }}" role="status">{{ c.summary }}</p>
                  @if (c.note) { <p class="muted small reason">{{ c.note }}</p> }
                  <ul class="verdicts">
                    @for (f of c.files; track f.path) {
                      <li class="verdict verdict--{{ tone(f.verdict, c) }}">
                        <span class="verdict__icon" aria-hidden="true">{{ icon(f.verdict) }}</span>
                        <button class="verdict__path" type="button" (click)="openFile.emit(f.path)" [title]="'Open ' + f.path + ' in the IDE'"><code>{{ f.path }}</code></button>
                        <span class="verdict__label">{{ f.detail ?? c.labels[f.verdict] }}</span>
                      </li>
                    } @empty { <li class="muted">The solution changes no comparable files in this lesson.</li> }
                  </ul>
                  <div class="cmp__actions">
                    <button class="btn btn--sm" type="button" (click)="askReveal()">{{ revealedOnce() ? 'Show the solution' : 'Reveal solution…' }}</button>
                    <span class="muted small">No solution code is shown until you reveal it.</span>
                  </div>
                }
              </section>
            }
          }
          @case ('solution') {
            @if (l.id === 'sample') {
              <div class="sol-actions">
                <button class="btn" type="button" (click)="loadDiff()" [disabled]="diffLoading()">@if (diffLoading()) { <span class="spinner"></span> } {{ diff() ? 'Refresh diff' : 'Show solution diff' }}</button>
                @if (!expanded()) { <button class="btn btn--ghost" type="button" (click)="expand.emit()" title="Give the diff the whole pane">Expand</button> }
              </div>
              <p class="muted small reason">{{ mutateReason() }}</p>
              @if (diffError(); as err) { <div class="note note--warn">{{ err }}</div> }
              @if (diff(); as d) { <app-diff-view [diff]="d" /> }
            } @else if (!reveal()) {
              <div class="gate">
                <strong>The solution is one deliberate click away.</strong>
                <p>Run <em>Check my work</em> first: it tells you, file by file, whether your work matches the answer key or is a valid alternative, without showing any solution code. Revealing shows your version beside the solution for every file.</p>
                <p class="muted small">{{ revealedOnce() ? 'You have revealed this lesson before, so it no longer counts as solved unaided.' : 'Once revealed, this lesson no longer counts as "solved unaided" on the dashboard.' }}</p>
                <div class="sol-actions">
                  <button class="btn btn--primary" type="button" (click)="askReveal()" [disabled]="revealing() || !practiceReady()">@if (revealing()) { <span class="spinner spinner--on-accent"></span> } {{ revealedOnce() ? 'Show the solution' : 'Reveal solution…' }}</button>
                  <button class="btn" type="button" (click)="runChecks()" [disabled]="running() || !l.checks.length || !practiceReady()">Check my work first</button>
                  <span class="grow"></span>
                  <button class="btn btn--danger btn--sm" type="button" (click)="confirm.set('reset')" [disabled]="!canMutate()" [title]="'git reset --hard lesson-' + l.id + '-start && git clean -fd'">Reset to lesson start</button>
                </div>
                @if (revealError(); as err) { <div class="note note--warn">{{ err }}</div> }
              </div>
            } @else {
              @let r = reveal()!;
              <div class="sol-actions">
                <span class="chip chip--warning">Solution revealed</span>
                <button class="btn btn--sm" type="button" (click)="doReveal()" [disabled]="revealing()">@if (revealing()) { <span class="spinner"></span> } Refresh</button>
                @if (!expanded()) { <button class="btn btn--ghost btn--sm" type="button" (click)="expand.emit()" title="Give the diffs the whole pane">Expand</button> }
                <span class="grow"></span>
                <button class="btn btn--danger btn--sm" type="button" (click)="confirm.set('reset')" [disabled]="!canMutate()" [title]="'git reset --hard lesson-' + l.id + '-start && git clean -fd'">Reset to lesson start</button>
                <button class="btn btn--sm" type="button" (click)="confirm.set('apply')" [disabled]="!canMutate()" title="Copy every file the answer key changes in this lesson into practice/">Apply whole solution</button>
              </div>
              <p class="cmp__summary cmp__summary--{{ r.outcome }}">{{ r.summary }}</p>
              @if (r.note) { <p class="muted small reason">{{ r.note }}</p> }
              @if (r.keyNote) { <p class="muted small reason">Answer key note: {{ r.keyNote }}</p> }
              <p class="muted small reason">Each diff reads <strong>yours → solution</strong>: red lines are in your file only, green lines are in the solution only.</p>
              @for (f of r.reveal; track f.path) {
                <section class="rfile">
                  <header class="rfile__head">
                    <span class="verdict__icon verdict--{{ tone(f.verdict, r) }}" aria-hidden="true">{{ icon(f.verdict) }}</span>
                    <button class="verdict__path" type="button" (click)="openFile.emit(f.path)" [title]="'Open ' + f.path + ' in the IDE'"><code>{{ f.path }}</code></button>
                    <span class="verdict__label">{{ f.label }}</span>
                    <span class="grow"></span>
                    @if (f.verdict !== 'matches' && f.verdict !== 'extra') {
                      <button class="btn btn--sm" type="button" (click)="applyFile(f)" [disabled]="applying() === f.path">@if (applying() === f.path) { <span class="spinner"></span> } Apply solution to this file</button>
                    }
                  </header>
                  @if (f.binary) { <p class="muted small">Binary file — not shown.</p> }
                  @else if (f.diff) { <app-diff-view [diff]="one(f)" [summaryBar]="false" /> }
                  @else if (f.verdict === 'extra') { <p class="muted small">Your own file; the solution does not have it. Nothing to compare.</p> }
                  @else { <p class="muted small">Identical to the solution.</p> }
                </section>
              }
            }
          }
        }
      </div>
    </div>

    @if (confirm() === 'reveal') {
      <app-confirm-dialog animate.leave="overlay-out" title="Reveal the solution?" body="You will see your version of every file beside the answer key's. This lesson will no longer count as solved unaided. You are asked only once per lesson." confirmLabel="Reveal solution" [danger]="false" (confirm)="doReveal()" (cancel)="confirm.set(undefined)" />
    } @else if (confirm() === 'reset') {
      <app-confirm-dialog animate.leave="overlay-out" title="Reset to the lesson start?" body="This discards every change you made since starting this lesson and deletes untracked files in practice/. Your commits before the lesson start are untouched." [detail]="'git reset --hard lesson-' + l.id + '-start && git clean -fd'" confirmLabel="Reset my repo" (confirm)="doReset()" (cancel)="confirm.set(undefined)" />
    } @else if (confirm() === 'apply') {
      <app-confirm-dialog animate.leave="overlay-out" title="Apply the solution?" body="Copies every file the answer key changes in this lesson into practice/ (overwriting yours) and commits. Use it when you are stuck and have read the diff." confirmLabel="Apply solution" [danger]="false" (confirm)="doApply()" (cancel)="confirm.set(undefined)" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; height: 100%; position: relative; overflow: hidden; container-type: inline-size; background: var(--bg); border: 1px solid var(--border-strong); border-bottom: 0; border-radius: inherit; }
    .grab { position: relative; display: flex; justify-content: center; flex: none; width: 100%; padding: 7px 0 5px; cursor: ns-resize; touch-action: none; user-select: none; -webkit-user-select: none; }
    /* a taller hit area than the visible bar, reaching a little above the sheet's edge */
    .grab::before { content: ''; position: absolute; inset: -6px 0 -2px; }
    .grab span { width: 40px; height: 4px; border-radius: var(--pill); background: var(--border-strong); transition: transform var(--t-fast) var(--ease); }
    .grab:hover span, .grab:focus-visible span { transform: scaleX(1.2); }
    .grab:focus-visible { outline: none; }
    .grab:focus-visible span { background: var(--accent); }
    :host-context(.lp--build) .grab { display: none; }
    :host-context(.lp--build) .tabs { padding-top: 10px; }
    :host-context(.lp--build) .tabs .expand, :host-context(.lp--build) .tabs .close { display: none; }
    .run__short { display: none; }
    @container (max-width: 620px) { .run .run__label { display: none; } .run .run__short { display: inline; } .segmented__item { padding: 0 10px; } }
    @container (max-width: 500px) { .tabs .close { display: none; } .segmented__item { padding: 0 8px; font-size: 12.5px; gap: 4px; } .tab__badge { padding: 0 3px; font-size: 10px; } .tabs { gap: 4px; padding-left: 8px; padding-right: 8px; } }
    @container (max-width: 560px) { .run .run__short { display: none; } .run { padding: 0 9px; } }
    @container (max-width: 420px) { .tab__badge { display: none; } .segmented__item { padding: 0 7px; } }
    .drawer { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    /* one row at every width: a badge appearing after a check run must not push the buttons onto a second row and move the content */
    .tabs { position: relative; display: flex; flex-wrap: nowrap; align-items: center; gap: 6px 8px; padding: 2px 10px 8px; border-bottom: 1px solid var(--border); flex: none; min-width: 0; }
    .tabs .segmented { flex: 0 1 auto; min-width: 0; overflow: hidden; }
    .tabs .btn { flex: none; }
    .tabs .run { margin-left: auto; }
    .tab__badge { font-family: var(--mono); font-size: 10.5px; padding: 0 6px; border-radius: var(--radius-xs); border: 1px solid var(--border-strong); color: var(--text-2); }
    .tab__badge--ok { border-color: var(--success); color: var(--success); }
    .tab__badge--bad { border-color: var(--danger); color: var(--danger); }
    .grow { flex: 1; }
    .run { height: 30px; }
    .spinner--on-accent { border-color: var(--accent-soft); border-top-color: var(--accent-ink); }
    .panel { position: relative; flex: 1; min-height: 0; padding: 16px 18px 24px; font-size: 14px; overflow-x: hidden; }
    .h { margin: 18px 0 8px; font-size: 12px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; color: var(--muted); }
    .h:first-child { margin-top: 0; }
    .muted { color: var(--muted); }
    .small { font-size: 12.5px; }
    .hint-text { margin: 6px 0 10px; font-size: 13px; color: var(--muted); }
    .note { padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); font-size: 13.5px; }
    .note--warn { border-color: var(--warning); background: var(--warning-soft); }
    .start { display: flex; align-items: center; gap: 14px; padding: 12px 14px; margin-bottom: 14px; border: 1px solid var(--accent); border-radius: var(--radius-sm); background: var(--accent-soft); }
    .start p { margin: 4px 0 0; font-size: 13px; color: var(--text-2); }
    .start .btn { margin-left: auto; flex: none; }
    .files { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; min-width: 0; }
    .files li { min-width: 0; }
    .file { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 5px 8px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--text); text-align: left; }
    .file:hover { background: var(--fill); }
    .file svg { width: 14px; height: 14px; color: var(--muted); flex: none; }
    .file code { min-width: 0; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .checklist { margin: 0; padding-left: 20px; color: var(--text-2); }
    .checklist li { margin: 3px 0; }
    .hints { list-style: none; margin: 0 0 12px; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
    .hint { padding: 10px 12px; border: 1px solid var(--border); border-left: 3px solid var(--bx-recipe); border-radius: var(--radius-sm); animation: reveal var(--t) var(--ease) both; }
    .hint__lvl { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--bx-recipe); margin-bottom: 4px; }
    .hint { min-width: 0; }
    .hint__text { line-height: 1.55; overflow-wrap: anywhere; }
    .hint__text code { font-size: 12.5px; background: var(--inline-code-bg); padding: 1px 5px; border-radius: var(--radius-xs); }
    .empty { display: grid; gap: 10px; justify-items: start; color: var(--text-2); }
    .empty p { margin: 0; }
    .results { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
    .result { border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; animation: reveal var(--t) var(--ease) both; animation-delay: calc(var(--i, 0) * 40ms); }
    @keyframes reveal { from { opacity: 0; transform: translateY(6px); } }
    .result--pass { border-color: var(--success); }
    .result--fail, .result--timeout { border-color: var(--danger); }
    .result--running { border-color: var(--accent); }
    .result__head { width: 100%; display: grid; grid-template-columns: 20px 1fr auto auto; align-items: center; gap: 10px; padding: 8px 10px; border: 0; background: transparent; color: var(--text); text-align: left; font-size: 13.5px; }
    .result__head:disabled { cursor: default; }
    .result__head:not(:disabled):hover { background: var(--fill); }
    .result__icon { display: inline-grid; place-items: center; width: 20px; height: 20px; }
    .result__icon svg { width: 15px; height: 15px; }
    .result--pass .result__icon { color: var(--success); }
    .result--fail .result__icon, .result--timeout .result__icon { color: var(--danger); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--border-strong); }
    .result__state { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
    .result--pass .result__state { color: var(--success); }
    .result--fail .result__state, .result--timeout .result__state { color: var(--danger); }
    .result--running .result__state { color: var(--accent); }
    .result__dur { font-family: var(--mono); font-size: 11.5px; color: var(--muted); min-width: 44px; text-align: right; }
    .result__out { margin: 0; padding: 10px 12px; border-top: 1px solid var(--border); background: var(--code-bg); font-size: 12.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; max-height: 260px; overflow: auto; color: var(--text-2); }
    .summary { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); animation: reveal var(--t) var(--ease) both; }
    .summary--ok { border-color: var(--success); background: var(--success-soft); }
    .summary--bad { border-color: var(--danger); background: var(--danger-soft); }
    .summary .btn { margin-left: auto; }
    .cmp { margin-top: 18px; animation: reveal var(--t) var(--ease) both; }
    .cmp .spinner { display: inline-block; vertical-align: -2px; margin-right: 6px; }
    .cmp__summary { margin: 0 0 10px; padding: 9px 12px; border-left: 3px solid var(--border-strong); font-weight: 600; }
    .cmp__summary--passes, .cmp__summary--alternative { border-color: var(--success); background: var(--success-soft); }
    .cmp__summary--not-yet { border-color: var(--danger); background: var(--danger-soft); }
    .cmp__summary--unknown { border-color: var(--warning); background: var(--warning-soft); }
    .verdicts { list-style: none; margin: 0 0 12px; padding: 0; border-top: 1px solid var(--border); }
    .verdict { display: grid; grid-template-columns: 20px minmax(0, 1fr); column-gap: 8px; align-items: baseline; padding: 7px 2px; border-bottom: 1px solid var(--border); }
    .verdict__icon { font-family: var(--mono); font-weight: 700; text-align: center; }
    /* long paths keep their file name visible: the ellipsis goes on the left */
    .verdict__path { display: block; min-width: 0; max-width: 100%; padding: 0; border: 0; background: transparent; text-align: left; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; direction: rtl; }
    .verdict__path code { font-size: 13px; direction: ltr; unicode-bidi: isolate; }
    .verdict__path:hover code { text-decoration: underline; }
    .verdict__label { grid-column: 2; font-size: 12.5px; color: var(--muted); }
    .verdict--ok .verdict__icon, .verdict__icon.verdict--ok { color: var(--success); }
    .verdict--ok .verdict__label { color: var(--success); }
    .verdict--bad .verdict__icon, .verdict__icon.verdict--bad { color: var(--danger); }
    .verdict--bad .verdict__label { color: var(--danger); }
    .verdict--warn .verdict__icon, .verdict__icon.verdict--warn { color: var(--warning); }
    .verdict--warn .verdict__label { color: var(--warning); }
    .verdict--info .verdict__icon, .verdict__icon.verdict--info { color: var(--muted); }
    .cmp__actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .gate { display: grid; gap: 10px; padding: 16px 18px; border: 1px solid var(--border); border-radius: var(--radius); }
    .gate p { margin: 0; color: var(--text-2); line-height: 1.55; }
    .rfile { margin: 0 0 18px; animation: reveal var(--t-slow) var(--ease-sheet) both; }
    .gate { animation: reveal var(--t) var(--ease) both; }
    .rfile__head .verdict__path { flex: 0 1 auto; }
    .rfile__head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 6px 0 8px; border-top: 1px solid var(--border); }
    .rfile__head .verdict__label { grid-column: auto; }
    .rfile__head .btn { align-self: center; }
    .sol-actions { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .reason { margin: 0 0 12px; }
    .task { font-family: var(--sans); font-size: 14px; line-height: 1.55; margin-bottom: 6px; }
    @media (min-width: 2200px) { .panel { font-size: 16px; } .h { font-size: 13.5px; } .small, .hint-text, .verdict__label { font-size: 14px; } .verdict__path code, .file code { font-size: 15px; } .result__head { font-size: 15.5px; } .result__out { font-size: 14px; } .task { font-size: 16px; } }
    .task :is(ol, ul) { padding-left: 20px; margin: 0 0 8px; }
    .task p { margin: 0 0 8px; }
    .task .callout { margin: 22px 0 12px; }
    .task .code-block pre.shiki { font-size: 13px; }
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
  readonly grabKey = output<KeyboardEvent>();
  /** Current, smallest and largest height of the sheet in px, for the handle's separator semantics. */
  readonly sheetNow = input<number | undefined>(undefined);
  readonly sheetMin = input<number | undefined>(undefined);
  readonly sheetMax = input<number | undefined>(undefined);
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
  protected readonly confirm = signal<'reset' | 'apply' | 'reveal' | undefined>(undefined);
  protected readonly comparing = signal(false);
  protected readonly comparison = signal<CompareResult | undefined>(undefined);
  protected readonly compareError = signal<string | undefined>(undefined);
  protected readonly reveal = signal<RevealResult | undefined>(undefined);
  protected readonly revealing = signal(false);
  protected readonly revealError = signal<string | undefined>(undefined);
  protected readonly applying = signal<string | undefined>(undefined);
  protected readonly revealedOnce = computed(() => this.lesson().revealed || !!this.reveal());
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
        this.comparison.set(undefined);
        this.compareError.set(undefined);
        this.reveal.set(undefined);
        this.revealError.set(undefined);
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
      // say everything the start did to the learner's files, not only what it added
      const removed = r.deleted.length ? `, ${r.deleted.length} removed (${r.deleted.map((f) => f.split('/').pop()).join(', ')})` : '';
      const replaced = r.overwritten.length ? `, ${r.overwritten.length} replaced (yours kept as .orig: ${r.overwritten.map((f) => f.split('/').pop()).join(', ')})` : '';
      if (r.needsInstall) this.toasts.show('package.json changed: run  npm install  in the IDE terminal (practice/) before building or checking.', 'info', 12000);
      this.toasts.success(r.alreadyStarted ? `Lesson ${r.lesson} was already started.` : `Lesson ${r.lesson} started — ${n} file${n === 1 ? '' : 's'} brought in${replaced}${removed}.`);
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
      void this.compare();
    });
  }

  /** Step 1 of "Check my work": per-file verdicts against the answer key — no solution code. */
  async compare(): Promise<void> {
    const l = this.lesson();
    if (l.id === 'sample') return;
    this.comparing.set(true);
    this.compareError.set(undefined);
    try {
      this.comparison.set(await this.api.compare(l.id));
    } catch (e) {
      this.comparison.set(undefined);
      this.compareError.set(errorMessage(e));
    } finally {
      this.comparing.set(false);
    }
  }

  /** Step 2: a deliberate second click. Confirmed once per lesson (the server remembers). */
  askReveal(): void {
    if (this.revealedOnce()) void this.doReveal();
    else this.confirm.set('reveal');
  }

  async doReveal(): Promise<void> {
    this.confirm.set(undefined);
    this.tab.set('solution');
    this.revealing.set(true);
    this.revealError.set(undefined);
    try {
      const r = await this.api.reveal(this.lessonId(), true);
      this.reveal.set(r);
      this.comparison.set(r);
      if (!this.expanded()) this.expand.emit(); // diffs need the whole pane
      this.changed.emit();
    } catch (e) {
      this.revealError.set(errorMessage(e));
    } finally {
      this.revealing.set(false);
    }
  }

  async applyFile(f: RevealFile): Promise<void> {
    this.applying.set(f.path);
    try {
      const r = await this.api.applySolutionFile(this.lessonId(), f.path);
      this.toasts.success(r.action === 'deleted' ? `${r.path} removed, as in the solution.` : `${r.path} now matches the solution.`);
      if (r.needsInstall) this.toasts.show('package.json changed: run  npm install  in the IDE terminal (practice/) before building or checking.', 'info', 12000);
      await this.doReveal();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.applying.set(undefined);
    }
  }

  one(f: RevealFile): DiffResponse {
    return { lesson: this.lessonId(), raw: '', files: f.diff ? [f.diff] : [] };
  }

  icon(v: Verdict): string {
    return v === 'matches' ? '=' : v === 'differs' ? '~' : v === 'missing' ? '−' : v === 'extra' ? '+' : '×';
  }

  tone(v: Verdict, c: CompareResult): 'ok' | 'bad' | 'warn' | 'info' {
    if (v === 'matches') return 'ok';
    if (v === 'extra') return 'info';
    if (v === 'differs') return !c.checks.known ? 'warn' : c.checks.allPass ? 'ok' : 'bad';
    return c.checks.known && c.checks.allPass ? 'warn' : 'bad';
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
      this.comparison.set(undefined);
      if (this.reveal()) await this.doReveal();
      this.changed.emit();
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  async doApply(): Promise<void> {
    this.confirm.set(undefined);
    try {
      const r = await this.api.applySolution(this.lessonId());
      this.toasts.success(`Solution applied: ${r.files.length} file${r.files.length === 1 ? '' : 's'} written${r.deleted.length ? `, ${r.deleted.length} removed` : ''}. The lesson now counts as "solution applied"; press Check my work to see the checks pass on it.`);
      if (r.needsInstall) this.toasts.show('package.json changed: run  npm install  in the IDE terminal (practice/) before building or checking.', 'info', 12000);
      if (this.reveal()) await this.doReveal();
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
