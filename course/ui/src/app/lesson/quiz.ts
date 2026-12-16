import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ApiService, type QuizQuestion, type QuizResult, errorMessage } from '../core/api.service';
import { ToastService } from '../core/toast.service';
import { type OptionOrder, shuffleOptions } from './shuffle';

/** Quiz: every question written out in full with its options; after submitting, every option shows its explanation. */
@Component({
  selector: 'app-quiz',
  template: `
    <section class="quiz" id="quiz" aria-labelledby="quiz-title">
      <header class="quiz__head">
        <h2 id="quiz-title">Check your understanding</h2>
        <span class="muted">{{ questions().length }} questions · pick one answer each</span>
        @if (record(); as r) { <span class="chip" [class.chip--success]="r.score === r.total">Last score {{ r.score }}/{{ r.total }}</span> }
      </header>
      <ol class="qs">
        @for (q of questions(); track q.id; let qi = $index) {
          @let res = resultFor(q.id);
          <li class="q" [class.q--right]="res?.correct" [class.q--wrong]="res && !res.correct">
            <p class="q__text"><span class="q__num">{{ qi + 1 }}.</span> <span [innerHTML]="q.questionHtml ?? q.question"></span></p>
            <div class="opts" role="radiogroup" [attr.aria-label]="'Question ' + (qi + 1)">
              @for (oi of orderOf(q); track oi; let di = $index) {
                @let o = q.options[oi];
                @let picked = answers()[q.id] === oi;
                @let ro = res?.options?.[oi];
                <label class="opt" [class.opt--picked]="picked && !res" [class.opt--correct]="ro?.correct" [class.opt--incorrect]="res && picked && !ro?.correct" [class.opt--muted]="res && !picked && !ro?.correct">
                  <input type="radio" [name]="'q-' + lessonId() + '-' + q.id" [value]="oi" [checked]="picked" [disabled]="!!res" (change)="pick(q.id, oi)" />
                  <span class="opt__mark" aria-hidden="true">
                    @if (ro?.correct) {
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>
                    } @else if (res && picked) {
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
                    } @else {
                      <span class="opt__letter">{{ letters[di] }}</span>
                    }
                  </span>
                  <span class="opt__body">
                    <span class="opt__text" [innerHTML]="o.html ?? o.text"></span>
                    @if (ro) {
                      <span class="opt__why" [innerHTML]="ro.explanationHtml ?? ro.explanation"></span>
                    }
                  </span>
                </label>
              }
            </div>
          </li>
        }
      </ol>
      <footer class="quiz__foot">
        @if (result(); as r) {
          <span class="score" [class.score--perfect]="r.score === r.total">{{ r.score }} / {{ r.total }} correct</span>
          <button class="btn" type="button" (click)="retry()">Try again</button>
        } @else {
          <span class="muted">{{ answered() }} of {{ questions().length }} answered</span>
          <button class="btn btn--primary" type="button" [disabled]="answered() < questions().length || submitting()" (click)="submit()">
            @if (submitting()) { <span class="spinner"></span> }
            Check answers
          </button>
        }
      </footer>
    </section>
  `,
  styles: `
    :host { display: block; }
    :host ::ng-deep code { font-family: var(--mono); font-size: 0.88em; padding: 0.08em 0.38em; border-radius: var(--radius-xs); background: var(--inline-code-bg); overflow-wrap: break-word; }
    .quiz { font-size: calc(var(--rs) - 2px); margin-top: 48px; padding-top: 28px; border-top: 1px solid var(--border); }
    .quiz__head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
    .quiz__head h2 { margin: 0; font-size: 1.5em; font-weight: 600; letter-spacing: -0.01em; }
    .muted { color: var(--muted); font-size: 13px; }
    .qs { list-style: none; margin: 0; padding: 0; display: grid; gap: 22px; }
    .q { padding: 18px 18px 14px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface);  }
    .q--right { border-color: var(--success); }
    .q--wrong { border-color: var(--danger); }
    .q__text { margin: 0 0 12px; font-size: 1em; font-weight: 500; line-height: 1.55; }
    .q__num { color: var(--accent); font-family: var(--mono); font-size: 13px; margin-right: 4px; }
    .opts { display: grid; gap: 8px; }
    .opt { display: grid; grid-template-columns: 24px 1fr; gap: 10px; align-items: start; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); cursor: pointer; transition: opacity var(--t-fast), transform var(--t-fast) var(--ease); }
    .opt:active { transform: scale(0.99); }
    .opt:hover { border-color: var(--border-strong); }
    .opt:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    .opt input { position: absolute; opacity: 0; width: 0; height: 0; }
    .opt--picked { border-color: var(--accent); background: var(--accent-soft); }
    .opt--correct { border-color: var(--success); background: var(--success-soft); cursor: default; }
    .opt--incorrect { border-color: var(--danger); background: var(--danger-soft); cursor: default; }
    .opt--muted { opacity: 0.8; cursor: default; }
    .opt__mark { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--border-strong); font-size: 11.5px; font-weight: 600; color: var(--muted); background: var(--surface); }
    .opt--picked .opt__mark { border-color: var(--accent); color: var(--accent); }
    .opt--correct .opt__mark { border-color: var(--success); color: var(--success); }
    .opt--incorrect .opt__mark { border-color: var(--danger); color: var(--danger); }
    .opt__mark svg { width: 14px; height: 14px; }
    .opt__body { display: grid; gap: 4px; }
    .opt__text { font-size: 0.94em; line-height: 1.5; }
    .opt__why { font-size: 0.86em; line-height: 1.55; color: var(--text-2); padding-top: 4px; border-top: 1px dashed var(--border); }
    .quiz__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; }
    .score { font-weight: 600; }
    .score--perfect { color: var(--success); }
  `,
})
export class Quiz {
  readonly lessonId = input.required<string>();
  readonly questions = input.required<QuizQuestion[]>();
  readonly record = input<{ score: number; total: number } | undefined>(undefined);
  readonly graded = output<QuizResult>();

  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly letters = 'ABCDEFGH';
  protected readonly answers = signal<Record<string, number>>({});
  protected readonly result = signal<QuizResult | undefined>(undefined);
  protected readonly submitting = signal(false);
  protected readonly answered = computed(() => Object.keys(this.answers()).length);
  /** Display order of each question's options (original indexes): fixed for one attempt, drawn again on retry. */
  protected readonly order = signal<OptionOrder>({});
  /** Original option indexes of a question in the order they are shown; `oi` in the template is always an ORIGINAL index. */
  orderOf(q: QuizQuestion): number[] { return this.order()[q.id] ?? q.options.map((_, i) => i); }

  constructor() {
    // reset when the lesson changes
    // Only a change of LESSON resets the attempt: grading refreshes the lesson object (a new `questions` array with the same
    // content), and that must not wipe the result or reshuffle under the reader.
    effect(() => { this.lessonId(); untracked(() => { this.answers.set({}); this.result.set(undefined); this.order.set(shuffleOptions(this.questions())); }); });
  }

  resultFor(id: string) { return this.result()?.results.find((r) => r.id === id); }

  pick(qid: string, idx: number): void {
    if (this.result()) return;
    this.answers.update((a) => ({ ...a, [qid]: idx }));
  }

  async submit(): Promise<void> {
    this.submitting.set(true);
    try {
      const r = await this.api.quiz(this.lessonId(), this.answers());
      this.result.set(r);
      this.graded.emit(r);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.submitting.set(false);
    }
  }

  retry(): void {
    this.answers.set({});
    this.result.set(undefined);
    this.order.set(shuffleOptions(this.questions()));
  }
}
